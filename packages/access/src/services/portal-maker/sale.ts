/**
 * A portal off sale and back on, shown on the space's landing page or not, and
 * deleted. Each at once: none of these is a draft.
 */
import {
  checkoutSessions,
  courseStages,
  courseSubscriptionPlans,
  courses,
  courseTierAccess,
  landingPages,
  stagePractices,
} from '@codex/database/schema';
import type { DraftPicture } from '@codex/image-processing';
import { ConflictError } from '@codex/service-errors';
import type { PortalDoc, PortalInUse, PortalSale } from '@codex/shared-types';
import { and, eq, gt, isNull, ne } from 'drizzle-orm';
import { keepPublicAddresses } from '../portal-addresses';
import { gatePieces } from '../portal-gates';
import type { Tx } from '../portal-path';
import { draftsOf, lockDraft } from './drafts';
import { type FoundPortal, isPageUp, stateOf } from './find';
import { countInside, countPayers, everybodyIn, NOBODY } from './inside';
import { picturesOf } from './pictures';
import { needsFirst, whatItNeeds } from './ready';
import { namedBy, standingOf } from './standing';

const saleOf = (portal: FoundPortal): PortalSale => ({
  state: stateOf(portal),
  pageUp: isPageUp(portal),
});

/** Another page of the same course, while a course can have two. */
async function otherPageOf(
  tx: Tx,
  { page, course }: FoundPortal,
  only?: 'public'
) {
  if (!course) return null;
  const [other] = await tx
    .select({ title: landingPages.title })
    .from(landingPages)
    .where(
      and(
        eq(landingPages.subjectType, 'course'),
        eq(landingPages.subjectId, course.id),
        ne(landingPages.id, page.id),
        isNull(landingPages.deletedAt),
        ...(only ? [eq(landingPages.status, 'published')] : [])
      )
    )
    .limit(1);
  return other ?? null;
}

/**
 * Today's Unpublish, with its page left up for whoever has a link and for those
 * inside, who keep it. `sale_ended_at` says so. Never `off_sale_at`: that one
 * means its creator has left, and it ends what people pay by the month.
 */
export async function setSale(
  tx: Tx,
  organizationId: string,
  portal: FoundPortal,
  on: boolean
): Promise<PortalSale> {
  const { id, page, course, own } = portal;
  const state = stateOf(portal);
  if (state === 'draft')
    throw new ConflictError('This portal was never published');
  if ((state === 'live') === on) return saleOf(portal);
  if (!own || !course)
    throw new ConflictError(
      `This page sells the same portal as “${course?.title ?? page.title}”. Change that one.`
    );
  await lockDraft(tx, id);
  if (on) await canBeSoldAgain(tx, organizationId, portal);
  else {
    const other = await otherPageOf(tx, portal, 'public');
    if (other)
      throw new ConflictError(
        `“${other.title}” is public as well, and sells the same portal. Take that one down first.`
      );
  }
  const status = on ? 'published' : 'draft';
  const saleEndedAt = on ? null : new Date();
  await tx
    .update(landingPages)
    .set({ status })
    .where(eq(landingPages.id, page.id));
  await tx
    .update(courses)
    .set({ status, saleEndedAt, slug: page.slug })
    .where(eq(courses.id, id));
  await keepPublicAddresses(tx, organizationId, id, page, {
    slug: page.slug,
    status,
  });
  return saleOf({
    ...portal,
    page: { ...page, status },
    course: { ...course, status, saleEndedAt, slug: page.slug },
  });
}

/** By what people had, not by the draft: that is what goes on sale. */
async function canBeSoldAgain(
  tx: Tx,
  organizationId: string,
  portal: FoundPortal
): Promise<void> {
  if (portal.course?.offSaleAt)
    throw new ConflictError(
      'Whoever made this portal has left this space, and what people pay for it by the month is ending. So it can’t be put on sale again from here.'
    );
  const { live, oldPage } = await standingOf(tx, portal, null);
  const doc: PortalDoc | null =
    live ?? (oldPage && { ...namedBy(oldPage), price: oldPage.price });
  if (!doc) throw new ConflictError('There is nothing here to put on sale');
  const { needs } = await whatItNeeds(tx, organizationId, portal, {
    doc,
    plan: doc.price,
    plansReady: false,
  });
  if (needs.length > 0) throw needsFirst(needs);
}

/** Off sale it isn't shown there, and it comes back with the portal. */
export async function setOnFront(
  tx: Tx,
  portal: FoundPortal,
  on: boolean
): Promise<void> {
  if (stateOf(portal) !== 'live')
    throw new ConflictError('Only a portal on sale can be shown there');
  await tx
    .update(landingPages)
    .set({ featured: on })
    .where(eq(landingPages.id, portal.page.id));
  if (portal.own)
    await tx
      .update(courses)
      .set({ onFront: on })
      .where(eq(courses.id, portal.id));
}

/** A checkout is open for half an hour; a payment made in its last minute has
 * as long again to be told of. */
const CHECKOUT_MS = 30 * 60 * 1000;

async function inUse(tx: Tx, courseId: string): Promise<PortalInUse> {
  const [paying] = await tx
    .select({ id: checkoutSessions.id })
    .from(checkoutSessions)
    .where(
      and(
        eq(checkoutSessions.courseId, courseId),
        eq(checkoutSessions.status, 'open'),
        gt(checkoutSessions.expiresAt, new Date(Date.now() - CHECKOUT_MS))
      )
    )
    .limit(1);
  return {
    inside: (await countInside(tx, [courseId])).get(courseId) ?? NOBODY,
    payers: await countPayers(tx, courseId),
    checkout: paying !== undefined,
  };
}

/**
 * Marked as deleted, with its page and its stages, and no row is removed. Not
 * while anybody has it, pays for it, or is paying for it now.
 *
 * @returns the pictures it had, for the clean-up to look at in a week.
 */
export async function removePortal(
  tx: Tx,
  organizationId: string,
  portal: FoundPortal
): Promise<DraftPicture[]> {
  const { id, page, own } = portal;
  const now = new Date();
  const dropPage = () =>
    tx
      .update(landingPages)
      .set({ deletedAt: now, status: 'draft' })
      .where(eq(landingPages.id, page.id));
  // A second page has nothing of its own yet: what it shows is the first one's.
  if (!own) {
    await dropPage();
    return [];
  }
  await lockDraft(tx, id);
  // Whoever is given it at this moment waits, and then finds it gone.
  await tx
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.id, id))
    .for('update');
  const use = await inUse(tx, id);
  if (
    everybodyIn(use.inside) > 0 ||
    use.payers.monthly + use.payers.yearly > 0 ||
    use.checkout
  )
    throw new ConflictError(
      'Somebody has this portal, so it can’t be deleted',
      {
        ...use,
      }
    );
  const other = await otherPageOf(tx, portal);
  if (other)
    throw new ConflictError(
      `“${other.title}” is a copy that still shares this portal. Change something in it first, and it becomes one of its own, or delete it.`
    );

  const draft = (await draftsOf(tx, [id])).get(id)?.doc ?? null;
  const { live, oldPage } = await standingOf(tx, portal, draft);
  const held = await tx
    .select({ content: stagePractices.contentId })
    .from(stagePractices)
    .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
    .where(
      and(
        eq(courseStages.courseId, id),
        isNull(courseStages.deletedAt),
        isNull(courseStages.retiredAt),
        isNull(stagePractices.retiredAt)
      )
    );
  await dropPage();
  await tx
    .update(courses)
    .set({ deletedAt: now, status: 'draft' })
    .where(eq(courses.id, id));
  await tx
    .update(courseStages)
    .set({ deletedAt: now })
    .where(and(eq(courseStages.courseId, id), isNull(courseStages.deletedAt)));
  await tx
    .update(courseTierAccess)
    .set({ removedAt: now })
    .where(
      and(eq(courseTierAccess.courseId, id), isNull(courseTierAccess.removedAt))
    );
  await tx
    .update(courseSubscriptionPlans)
    .set({ isActive: false })
    .where(eq(courseSubscriptionPlans.courseId, id));
  await gatePieces(tx, organizationId, {
    holds: [],
    held: [...new Set(held.map(({ content }) => content))],
  });
  return [draft, live, oldPage && namedBy(oldPage)].flatMap((doc) =>
    doc ? picturesOf(doc) : []
  );
}
