/**
 * The addresses a portal has been public at (`portal_addresses`), the one it
 * is at now among them. Each leads to the portal itself, not to its next
 * address, so after any number of changes one step is enough.
 */
import type { DatabaseClient } from '@codex/database';
import { courses, portalAddresses } from '@codex/database/schema';
import { and, eq, isNull, ne, type SQL, sql } from 'drizzle-orm';
import { pageAnswers, type Tx } from './portal-path';

const at = (organizationId: string, slug: string): SQL[] => [
  eq(portalAddresses.organizationId, organizationId),
  eq(portalAddresses.slug, slug),
];

/**
 * Whether links to this address still lead to a portal other than `courseId`.
 * Then it is not free: whoever kept such a link would land in somebody else's
 * portal. A deleted portal gives its addresses up.
 */
export async function addressLeadsElsewhere(
  tx: Tx,
  organizationId: string,
  slug: string,
  courseId: string | null
): Promise<boolean> {
  const [taken] = await tx
    .select({ courseId: portalAddresses.courseId })
    .from(portalAddresses)
    .innerJoin(
      courses,
      and(eq(courses.id, portalAddresses.courseId), isNull(courses.deletedAt))
    )
    .where(
      and(
        ...at(organizationId, slug),
        ...(courseId ? [ne(portalAddresses.courseId, courseId)] : [])
      )
    )
    .limit(1);
  return taken !== undefined;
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
  if (leaves) await keepAddress(tx, organizationId, was.slug, courseId);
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
  courseId: string
): Promise<void> {
  await tx
    .insert(portalAddresses)
    .values({ organizationId, slug, courseId })
    .onConflictDoUpdate({
      target: [portalAddresses.organizationId, portalAddresses.slug],
      set: { courseId, createdAt: new Date() },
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
