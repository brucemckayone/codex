/**
 * Somebody's portals, in the two lists that show them: which are open to them
 * now, and the path of those that are. A list and a portal's own page must
 * never say different things about it.
 *
 * Real DB. Every row hangs off this file's own organisation and people.
 */
import { randomUUID } from 'node:crypto';
import {
  courseEnrollments,
  courseStages,
  courses,
  entitlements,
  subscriptions,
} from '@codex/database/schema';
import { eq, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { resolveCourseDisputePauses } from '../content-access/access-decision';
import { CourseJourneyService } from '../course-journey-service';
import { DAY, portalWorld } from './helpers/portal-world';

// The real one, watched: one test has it fail.
vi.mock('../content-access/access-decision', async (original) => {
  const real =
    await original<typeof import('../content-access/access-decision')>();
  return {
    ...real,
    resolveCourseDisputePauses: vi.fn(real.resolveCourseDisputePauses),
  };
});
const pausesRead = vi.mocked(resolveCourseDisputePauses);

const world = await portalWorld();
const { db, journey, access, orgId, tierId } = world;
const { person, portal, practice, page, stage, tick } = world;

afterAll(() => world.clear());

/** A portal with a page, two stages and three practices. */
async function walked() {
  const { id, stageId } = await portal();
  await page(id);
  const second = await stage(id, 7);
  return {
    id,
    pieces: [
      await practice(stageId),
      await practice(stageId, { contentType: 'written' }),
      await practice(second),
    ],
  };
}
const goneInto = (userId: string, courseId: string) =>
  db
    .insert(courseEnrollments)
    .values({ userId, courseId, source: 'first_access' });
const buys = (userId: string, courseId: string) =>
  db.insert(entitlements).values({
    userId,
    courseId,
    organizationId: orgId,
    source: 'course_purchase',
  });

/** Both lists on one portal. */
async function shelves(userId: string, courseId: string) {
  const cards = await journey.listEnrolledJourneys(userId, orgId, undefined, {
    paths: true,
  });
  const rows = await journey.listEnrolledCourses(userId, orgId);
  const card = cards.find((c) => c.courseId === courseId);
  const row = rows.find((r) => r.course.id === courseId);
  if (!card || !row) throw new Error('it is not on both shelves');
  return { card, row };
}

describe('the path on the shelf', () => {
  it('is the one its own page has, for each of theirs, with their own ticks', async () => {
    const [first, second, theirs] = [
      await walked(),
      await walked(),
      await walked(),
    ];
    const member = await person();
    const other = await person();
    for (const p of [first, second]) await goneInto(member, p.id);
    await goneInto(other, first.id);
    for (const piece of [first.pieces[0], second.pieces[2]]) {
      if (piece) await tick(member, piece, '2026-03-04');
    }
    if (first.pieces[1]) await tick(other, first.pieces[1], '2026-03-04');

    for (const { id } of [first, second]) {
      const { card } = await shelves(member, id);
      const own = await journey.getCourseDashboard(member, id);
      expect(card.path?.stages).toHaveLength(2);
      expect(card.path?.completions).toHaveLength(1);
      expect(card.path).toEqual({
        stages: own?.stages,
        completions: own?.completions,
      });
    }
    const all = await journey.listEnrolledJourneys(member, orgId, undefined, {
      paths: true,
    });
    expect(all.map((c) => c.courseId)).not.toContain(theirs.id);
  });

  it('is not there when nobody asked for it', async () => {
    const { id } = await walked();
    const member = await person();
    await goneInto(member, id);
    const [card] = await journey.listEnrolledJourneys(member, orgId);
    expect(card).not.toHaveProperty('path');
    expect(card).not.toHaveProperty('open');
  });
});

describe('two in one place go by their id, every time they are read', () => {
  /** Four ids, first to last. */
  const four = () => Array.from({ length: 4 }, () => randomUUID()).sort();
  /** Neither first to last nor last to first: a database may well give either. */
  const mixed = (ids: string[]) => [2, 0, 3, 1].flatMap((i) => ids[i] ?? []);
  /** Asked without the indexes, which hold a portal's rows by id already. */
  const dashboard = (userId: string, courseId: string) =>
    db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config(name, 'off', true) FROM unnest(ARRAY['enable_indexscan', 'enable_indexonlyscan', 'enable_bitmapscan']) AS name`
      );
      return new CourseJourneyService({
        db: tx as unknown as typeof db,
        environment: 'test',
        offers: undefined,
      }).getCourseDashboard(userId, courseId);
    });

  it('practices of a stage', async () => {
    const { id, stageId } = await portal();
    const pieces = four();
    for (const piece of mixed(pieces)) await practice(stageId, { id: piece });

    const own = await dashboard(await person(), id);
    expect(own?.stages.map((s) => s.practices.map((p) => p.contentId))).toEqual(
      [pieces]
    );
  });

  it('stages that were taken out, for somebody who keeps them', async () => {
    const { id } = await portal();
    const buyer = await person('none');
    await buys(buyer, id);
    const stages = four();
    for (const one of mixed(stages)) {
      await db.insert(courseStages).values({
        id: one,
        courseId: id,
        name: 'Taken out',
        sortOrder: 5,
        retiredAt: sql`now()`,
      });
      await practice(one);
    }

    const own = await dashboard(buyer, id);
    expect(own?.kept?.map((s) => s.id)).toEqual(stages);
  });
});

describe('open or closed: what its own door says', () => {
  it.each([
    ['out', {}],
    ['taken down', { status: 'draft' }],
  ] as const)('one that is %s: open to who bought it, closed once their membership has ended', async (_state, values) => {
    const { id } = await walked();
    const buyer = await person('none');
    await buys(buyer, id);
    const member = await person();
    const ended = await person();
    for (const who of [buyer, member, ended]) await goneInto(who, id);
    await db
      .update(subscriptions)
      .set({ currentPeriodEnd: new Date(Date.now() - DAY) })
      .where(eq(subscriptions.userId, ended));
    await db
      .update(courses)
      .set({ title: 'A portal', ...values })
      .where(eq(courses.id, id));

    for (const who of [buyer, member, ended]) {
      const { card, row } = await shelves(who, id);
      const door = await access.canEnterCourse(who, id);
      expect(door).toBe(who !== ended);
      expect({ card: card.open, row: row.open }).toEqual({
        card: door,
        row: door,
      });
      expect(card.path === null).toBe(!door);
      // Closed, it is still theirs to see: how far they were, and the way back.
      expect(card.totalPractices).toBe(3);
      expect(row.progress.total).toBe(3);
      expect(row.includedInTierIds).toEqual([tierId]);
      expect(card.includedInTierIds).toEqual([tierId]);
    }
  });

  it('one that was never out has no path, as it has no page', async () => {
    const { id } = await walked();
    const buyer = await person('none');
    await buys(buyer, id);
    await goneInto(buyer, id);
    await db
      .update(courses)
      .set({ status: 'draft', publishedAt: null })
      .where(eq(courses.id, id));
    expect(await journey.getCourseDashboard(buyer, id)).toBeNull();
    const { card, row } = await shelves(buyer, id);
    expect(card).toMatchObject({ open: false, path: null });
    expect(row.open).toBe(false);
  });

  it('one held back by a payment dispute says that, on both; one that has ended does not', async () => {
    const { id } = await walked();
    const [disputed, ended, member] = [
      await person(),
      await person(),
      await person(),
    ];
    for (const who of [disputed, ended, member]) await goneInto(who, id);
    const theirs = (who: string) => eq(subscriptions.userId, who);
    await db
      .update(subscriptions)
      .set({ disputedAt: new Date() })
      .where(theirs(disputed));
    await db
      .update(subscriptions)
      .set({ currentPeriodEnd: new Date(Date.now() - DAY) })
      .where(theirs(ended));

    for (const [who, open, disputeHold] of [
      [disputed, false, 'subscription_dispute'],
      [ended, false, null],
      [member, true, null],
    ] as const) {
      const { card, row } = await shelves(who, id);
      expect({ card: card.open, row: row.open }).toEqual({
        card: open,
        row: open,
      });
      expect(card.disputeHold).toBe(disputeHold);
      expect(row.disputeHold).toBe(disputeHold);
    }

    // It could not be read: neither says why, and neither has a way to pay.
    pausesRead.mockRejectedValueOnce(new Error('no answer'));
    pausesRead.mockRejectedValueOnce(new Error('no answer'));
    const { card, row } = await shelves(disputed, id);
    expect(card.open).toBe(false);
    expect(card).not.toHaveProperty('disputeHold');
    expect(row.open).toBe(false);
    expect(row).not.toHaveProperty('disputeHold');
    expect(row).not.toHaveProperty('priceCents');
    expect(row).not.toHaveProperty('includedInTierIds');
  });

  it('does not ask about disputes when every one of theirs is open', async () => {
    const { id } = await walked();
    const member = await person();
    await goneInto(member, id);
    pausesRead.mockClear();
    const [card] = await journey.listEnrolledJourneys(
      member,
      orgId,
      undefined,
      { paths: true }
    );
    expect(card).toMatchObject({ open: true, disputeHold: null });
    expect(pausesRead).not.toHaveBeenCalled();
  });
});
