/**
 * The addresses a portal has been public at (`portal_addresses`), the one it
 * is at now among them. Each leads to the portal itself, not to its next
 * address, so after any number of changes one step is enough.
 */
import type { DatabaseClient } from '@codex/database';
import { courses, landingPages, portalAddresses } from '@codex/database/schema';
import { ConflictError } from '@codex/service-errors';
import { and, eq, isNull, ne, type SQL, sql } from 'drizzle-orm';
import { pageAnswers, type Tx } from './portal-path';

const at = (organizationId: string, slug: string): SQL[] => [
  eq(portalAddresses.organizationId, organizationId),
  eq(portalAddresses.slug, slug),
];

/** Whose address it is: it is theirs now, or links to it still lead to them. */
export interface AddressHolder {
  title: string;
  now: boolean;
}

/**
 * Who has this address already, in this space, or null when it is free. Pages
 * and courses share their addresses, and so does everything they have left
 * behind: whoever kept a link to an old one would land in somebody else's
 * portal. A deleted portal gives its addresses up.
 */
export async function whoHasAddress(
  tx: Tx,
  organizationId: string,
  slug: string,
  own: { pageId: string | null; courseId: string | null }
): Promise<AddressHolder | null> {
  const [page] = await tx
    .select({ title: landingPages.title })
    .from(landingPages)
    .where(
      and(
        eq(landingPages.organizationId, organizationId),
        eq(landingPages.slug, slug),
        isNull(landingPages.deletedAt),
        ...(own.pageId ? [ne(landingPages.id, own.pageId)] : [])
      )
    )
    .limit(1);
  if (page) return { ...page, now: true };
  const [course] = await tx
    .select({ title: courses.title })
    .from(courses)
    .where(
      and(
        eq(courses.organizationId, organizationId),
        eq(courses.slug, slug),
        isNull(courses.deletedAt),
        ...(own.courseId ? [ne(courses.id, own.courseId)] : [])
      )
    )
    .limit(1);
  if (course) return { ...course, now: true };
  const [left] = await tx
    .select({ title: courses.title })
    .from(portalAddresses)
    .innerJoin(
      courses,
      and(eq(courses.id, portalAddresses.courseId), isNull(courses.deletedAt))
    )
    .where(
      and(
        ...at(organizationId, slug),
        ...(own.courseId ? [ne(portalAddresses.courseId, own.courseId)] : [])
      )
    )
    .limit(1);
  return left ? { ...left, now: false } : null;
}

/** A title can be longer than an address: this much of it, and a number after. */
const FROM_TITLE = 150;

/** The address a title suggests: small letters, numbers and single hyphens. */
export function slugifyTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+/, '')
      .slice(0, FROM_TITLE)
      .replace(/-+$/, '') || 'untitled'
  );
}

/**
 * A free address for a new portal: `base`, else `base-2`, `base-3` and so on.
 * Inside the transaction that takes it. Nothing here is locked: of two that ask
 * at once, the unique indexes refuse the second.
 */
export async function freeAddress(
  tx: Tx,
  organizationId: string,
  base: string
): Promise<string> {
  const nobody = { pageId: null, courseId: null };
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    if (!(await whoHasAddress(tx, organizationId, candidate, nobody)))
      return candidate;
  }
  throw new ConflictError(
    'Could not find an available slug for this title — try a different title'
  );
}

/** Where a portal's page stands: its address, and whether anybody can read it. */
interface Standing {
  slug: string;
  status: string;
}

/**
 * An address that has been public is the portal's for good, for there are links
 * to it. So it is written down when it becomes public, and one from before
 * anybody wrote them down when its page moves, or is taken down. A draft's own
 * is not: whoever types a name would take every half of it, too.
 */
export async function keepPublicAddresses(
  tx: Tx,
  organizationId: string,
  courseId: string,
  was: Standing & { publishedAt: Date | null },
  now: Standing
): Promise<void> {
  const moves = was.slug !== now.slug;
  const wasPublic = was.status === 'published';
  const isPublic = now.status === 'published';
  const leaves = wasPublic
    ? moves || !isPublic
    : moves && was.publishedAt && !(await hasAddress(tx, courseId));
  // One that is written down late is this portal's only if no other has it: a
  // second page was at it for the course that they shared.
  if (leaves)
    await keepAddress(tx, organizationId, was.slug, courseId, {
      ifFree: !wasPublic,
    });
  if (isPublic && (moves || !wasPublic)) {
    await keepAddress(tx, organizationId, now.slug, courseId);
  }
}

async function hasAddress(tx: Tx, courseId: string): Promise<boolean> {
  const [one] = await tx
    .select({ slug: portalAddresses.slug })
    .from(portalAddresses)
    .where(eq(portalAddresses.courseId, courseId))
    .limit(1);
  return one !== undefined;
}

/** From now on this address leads to the portal, wherever that goes. */
export async function keepAddress(
  tx: Tx,
  organizationId: string,
  slug: string,
  courseId: string,
  { ifFree = false }: { ifFree?: boolean } = {}
): Promise<void> {
  await tx
    .insert(portalAddresses)
    .values({ organizationId, slug, courseId })
    .onConflictDoUpdate({
      target: [portalAddresses.organizationId, portalAddresses.slug],
      set: { courseId, createdAt: new Date() },
      ...(ifFree && {
        setWhere: sql`NOT EXISTS (SELECT 1 FROM ${courses} WHERE ${courses.id} = ${portalAddresses.courseId} AND ${courses.deletedAt} IS NULL)`,
      }),
    });
}

/** The portal an old address belongs to, where it is now, and whether its page answers a visitor. */
export async function movedAddress(
  db: DatabaseClient,
  organizationId: string,
  slug: string
): Promise<{ courseId: string; slug: string; open: boolean } | null> {
  const [moved] = await db
    .select({
      courseId: courses.id,
      slug: courses.slug,
      open: sql<boolean>`${pageAnswers()}`,
    })
    .from(portalAddresses)
    .innerJoin(
      courses,
      and(eq(courses.id, portalAddresses.courseId), isNull(courses.deletedAt))
    )
    .where(
      and(...at(organizationId, slug), ne(courses.slug, portalAddresses.slug))
    )
    .limit(1);
  return moved ?? null;
}
