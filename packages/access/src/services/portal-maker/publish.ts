/**
 * Put a draft live: every row it changes, written by the one transaction that
 * holds the portal. `published.ts` reads it back.
 *
 * Nothing here is deleted. A stage or a practice that was taken out is dated,
 * for those who were in before keep it; so is a membership. What today's
 * builder kept of the old page (its sections) is left as it was.
 */
import {
  courseStages,
  courses,
  courseTierAccess,
  landingPages,
  portalDrafts,
  stagePractices,
} from '@codex/database/schema';
import type { DraftPicture } from '@codex/image-processing';
import { ConflictError } from '@codex/service-errors';
import type { PageOffer, PageSeo, PortalDoc } from '@codex/shared-types';
import { and, eq, isNull, notInArray, sql } from 'drizzle-orm';
import { keepPublicAddresses } from '../portal-addresses';
import { gatePieces } from '../portal-gates';
import type { Tx } from '../portal-path';
import { piecesOf } from './document';
import type { FoundPortal } from './find';
import { letGo } from './pictures';
import type { Ready } from './ready';
import { namedBy, type Standing } from './standing';

/** @returns the pictures it lets go of: nothing here names them any more. */
export async function putLive(
  tx: Tx,
  organizationId: string,
  portal: FoundPortal,
  userId: string,
  rev: number,
  { doc, standing, memberships }: Ready
): Promise<DraftPicture[]> {
  const now = new Date();
  const { id, page } = portal;
  await writePath(tx, organizationId, id, doc, now);
  await writeCourse(tx, portal, doc, standing, now);
  await writeMemberships(tx, organizationId, id, memberships, now);
  await writeOldPage(tx, portal, doc, memberships, now);
  await keepPublicAddresses(tx, organizationId, id, page, {
    slug: page.slug,
    status: 'published',
  });
  // The number goes on counting, so a tab that was open is told of this.
  await tx
    .update(portalDrafts)
    .set({
      doc: null,
      rev: rev + 1,
      publishedRev: rev,
      changes: 0,
      savedBy: userId,
      savedAt: now,
    })
    .where(eq(portalDrafts.courseId, id));
  return replaced(standing, doc);
}

/** Not those of a stage that was taken out: whoever keeps it sees them still. */
function replaced({ live, oldPage }: Standing, doc: PortalDoc): DraftPicture[] {
  const before = live ?? (oldPage && namedBy(oldPage));
  if (!before) return [];
  const stays = new Set(doc.stages.map(({ id }) => id));
  return letGo(
    { ...before, stages: before.stages.filter(({ id }) => stays.has(id)) },
    doc
  );
}

/** Far above every place a stage can have. */
const ASIDE = 1_000_000;

async function writePath(
  tx: Tx,
  organizationId: string,
  courseId: string,
  doc: PortalDoc,
  now: Date
): Promise<void> {
  const onOffer = and(
    eq(courseStages.courseId, courseId),
    isNull(courseStages.deletedAt),
    isNull(courseStages.retiredAt)
  );
  const held = await tx
    .select({ content: stagePractices.contentId })
    .from(stagePractices)
    .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
    .where(and(onOffer, isNull(stagePractices.retiredAt)));

  const ids = doc.stages.map((stage) => stage.id);
  await tx
    .update(courseStages)
    .set({ retiredAt: now })
    .where(
      and(
        onOffer,
        ...(ids.length > 0 ? [notInArray(courseStages.id, ids)] : [])
      )
    );
  // No two on offer may ever have one place, not even while this is written.
  await tx
    .update(courseStages)
    .set({ sortOrder: sql`${courseStages.sortOrder} + ${ASIDE}` })
    .where(onOffer);
  if (doc.stages.length > 0) {
    const written = await tx
      .insert(courseStages)
      .values(
        doc.stages.map((stage, sortOrder) => ({
          id: stage.id,
          courseId,
          name: stage.name.trim(),
          gloss: stage.gloss || null,
          about: stage.about || null,
          pictureKey: stage.picture?.key ?? null,
          sortOrder,
        }))
      )
      .onConflictDoUpdate({
        target: courseStages.id,
        set: {
          name: sql`excluded.name`,
          gloss: sql`excluded.gloss`,
          about: sql`excluded.about`,
          pictureKey: sql`excluded.picture_key`,
          sortOrder: sql`excluded.sort_order`,
          retiredAt: null,
          deletedAt: null,
          updatedAt: now,
        },
        setWhere: eq(courseStages.courseId, courseId),
      })
      .returning();
    // Asked before (`stagesAreItsOwn`), and made another portal's since.
    if (written.length !== doc.stages.length)
      throw new ConflictError('A stage here belongs to another portal');
  }

  // Of one that stands twice in a stage, the first place counts.
  const places = new Map(
    doc.stages.flatMap(({ id, practices }) =>
      practices
        .map(({ content, tryIt }, sortOrder) => ({
          stageId: id,
          contentId: content,
          sortOrder,
          tryIt,
        }))
        .reverse()
        .map((place) => [`${id} ${place.contentId}`, place] as const)
    )
  );
  const pairs = sql.join(
    [...places.values()].map(
      (place) => sql`(${place.stageId}::uuid, ${place.contentId}::uuid)`
    ),
    sql`, `
  );
  await tx
    .update(stagePractices)
    .set({ retiredAt: now })
    .where(
      and(
        isNull(stagePractices.retiredAt),
        sql`${stagePractices.stageId} IN (SELECT ${courseStages.id} FROM ${courseStages} WHERE ${courseStages.courseId} = ${courseId})`,
        ...(places.size > 0
          ? [
              sql`(${stagePractices.stageId}, ${stagePractices.contentId}) NOT IN (${pairs})`,
            ]
          : [])
      )
    );
  if (places.size > 0)
    await tx
      .insert(stagePractices)
      .values([...places.values()])
      .onConflictDoUpdate({
        target: [stagePractices.stageId, stagePractices.contentId],
        set: {
          sortOrder: sql`excluded.sort_order`,
          tryIt: sql`excluded.try_it`,
          retiredAt: null,
        },
      });
  await gatePieces(tx, organizationId, {
    holds: [...new Set(piecesOf(doc))],
    held: [...new Set(held.map(({ content }) => content))],
  });
}

const orNull = (text: string) => text.trim() || null;

async function writeCourse(
  tx: Tx,
  { id, page, course }: FoundPortal,
  doc: PortalDoc,
  standing: Standing,
  now: Date
): Promise<void> {
  const { guide, today = {} } = { guide: doc.guide, today: doc.choices.today };
  const { picture, ...said } = guide;
  // Left off its page, it is served to nobody.
  const reel = today.reelOn === false ? null : today.reel;
  const story = typeof today.story === 'string' ? today.story : '';
  await tx
    .update(courses)
    .set({
      title: doc.title.trim(),
      slug: page.slug,
      status: 'published',
      publishedAt: course?.publishedAt ?? now,
      saleEndedAt: null,
      // As cards and lists read them.
      lede: orNull(doc.line),
      guide: sql`COALESCE(${courses.guide}, '{}'::jsonb) || ${JSON.stringify({
        name: guide.name.trim(),
        bio: story,
        quote: guide.words,
      })}::jsonb`,
      priceCents: doc.price.once,
      coverImageKey: doc.cover?.key ?? null,
      coverEngraving: doc.cover?.drawn ?? null,
      guidePictureKey: picture?.key ?? null,
      introVideoMediaId: doc.film,
      previewVideoMediaId: typeof reel === 'string' && reel ? reel : null,
      // The picture of its own first screen, and the clip that plays where there
      // is no film: cleared by name, and else left as they are.
      ...(doc.firstPicture ? {} : { heroImageKey: null }),
      ...(doc.film ? {} : { heroMediaId: null }),
      page: doc.page,
      pageChoices: doc.choices,
      searchWords: doc.searchWords,
      words: {
        line: doc.line,
        forYou: doc.forYou,
        after: doc.after,
        needs: doc.needs,
        voices: doc.voices,
        faq: doc.faq,
        off: doc.off,
        payWords: doc.payWords,
        ours: doc.ours,
        guide: said,
      },
      oldPageWords: doc.oldWords,
      onFront: page.featured,
      // Its first publish: the page it had goes one day, and links name it.
      ...(standing.live || page.id === id ? {} : { oldPageId: page.id }),
    })
    .where(eq(courses.id, id));
}

async function writeMemberships(
  tx: Tx,
  organizationId: string,
  courseId: string,
  memberships: readonly string[],
  now: Date
): Promise<void> {
  await tx
    .update(courseTierAccess)
    .set({ removedAt: now })
    .where(
      and(
        eq(courseTierAccess.courseId, courseId),
        isNull(courseTierAccess.removedAt),
        ...(memberships.length > 0
          ? [notInArray(courseTierAccess.tierId, [...memberships])]
          : [])
      )
    );
  if (memberships.length === 0) return;
  // One that stays is not written again: it says since when it opens this.
  await tx
    .insert(courseTierAccess)
    .values(memberships.map((tierId) => ({ courseId, tierId, organizationId })))
    .onConflictDoUpdate({
      target: [courseTierAccess.courseId, courseTierAccess.tierId],
      set: { removedAt: null },
    });
}

/**
 * The page's own row, for whatever still finds a portal by it: its name, its
 * address, its state and its price. Never its sections: visitors' pages stopped
 * reading those, and they are all there is of what the maker has no place for.
 */
async function writeOldPage(
  tx: Tx,
  { page }: FoundPortal,
  doc: PortalDoc,
  memberships: readonly string[],
  now: Date
): Promise<void> {
  const { once, monthly } = doc.price;
  const offer: PageOffer = {
    tiersEnabled: memberships.length > 0,
    subscriptionEnabled: monthly !== null,
    subscriptionPriceCents: monthly,
    oneOffEnabled: once !== null,
    oneOffPriceCents: once,
  };
  const seo: PageSeo = {
    title: doc.searchWords.title,
    description: doc.searchWords.line,
  };
  await tx
    .update(landingPages)
    .set({
      title: doc.title.trim(),
      status: 'published',
      publishedAt: page.publishedAt ?? now,
      offer,
      seo: sql`COALESCE(${landingPages.seo}, '{}'::jsonb) || ${JSON.stringify(seo)}::jsonb`,
    })
    .where(eq(landingPages.id, page.id));
}
