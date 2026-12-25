/**
 * Ticking a practice off, and the day a portal is finished.
 *
 * The last tick finishes it, once, for the one who ticked. What the card
 * counts, what the path shows and what "finished" means are one rule, so a
 * card never says "6 of 7" over a path with nothing left on it.
 *
 * Real DB. Every row hangs off this file's own organisations and people.
 */
import {
  content,
  courseEnrollments,
  subscriptions,
} from '@codex/database/schema';
import { gateContentToTiers } from '@codex/test-utils';
import { and, eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { DAY, portalWorld } from './helpers/portal-world';

const world = await portalWorld();
const { db, journey, access, orgId, tierId } = world;
const { person, portal, stage, practice, tick, rows } = world;

afterAll(() => world.clear());

const tickOff = (userId: string, contentId: string) =>
  journey.recordPracticeCompletion(userId, contentId, 'manual');
const goneIn = async (courseId: string) => {
  const member = await person();
  await journey.enterPortal(member, courseId);
  return member;
};
const finishedOn = async (userId: string, courseId: string) =>
  (await rows(userId, courseId))[0]?.completedAt ?? null;
/** A practice that opens with the membership, and not by itself. */
const membersOnly = async (stageId: string) => {
  const contentId = await practice(stageId);
  await gateContentToTiers(db, {
    contentId,
    organizationId: orgId,
    tierIds: [tierId],
  });
  return contentId;
};
const takeDown = (contentId: string) =>
  db.update(content).set({ status: 'draft' }).where(eq(content.id, contentId));

describe('the last practice of a portal', () => {
  it('finishes it, on the day of that tick, and says so once', async () => {
    const { id, stageId } = await portal();
    const [one, two] = [await practice(stageId), await practice(stageId)];
    const member = await goneIn(id);
    const other = await goneIn(id);
    await tickOff(other, one);

    expect(await tickOff(member, one)).toMatchObject({
      first: true,
      finished: [],
    });
    const last = await tickOff(member, two);
    expect(last).toMatchObject({
      contentId: two,
      source: 'manual',
      first: true,
      finished: [
        { courseId: id, title: 'Bone Deep', completedAt: last.completedAt },
      ],
    });
    expect((await finishedOn(member, id))?.toISOString()).toBe(
      last.completedAt
    );
    expect(await finishedOn(other, id)).toBeNull();

    // The same tick from another device: nothing new, and no second moment.
    expect(await tickOff(member, two)).toEqual({
      contentId: two,
      completedAt: last.completedAt,
      source: 'manual',
      first: false,
      finished: [],
    });
  });

  it('finishes every portal of theirs that it was the last of', async () => {
    const a = await portal({ title: 'Bone Deep' });
    const b = await portal({ title: 'Ash and Honey' });
    const c = await portal({ title: 'Not in it' });
    const shared = await practice(a.stageId);
    for (const { stageId } of [b, c]) await world.hold(stageId, shared);
    await practice(b.stageId);
    const member = await goneIn(a.id);
    await journey.enterPortal(member, b.id);

    // Not `b`, which has one more; not `c`, which they never went into.
    expect((await tickOff(member, shared)).finished).toMatchObject([
      { courseId: a.id, title: 'Bone Deep' },
    ]);
    expect(await finishedOn(member, b.id)).toBeNull();
    expect(await rows(member, c.id)).toEqual([]);
  });

  it('two of them at once, in two tabs: it is finished, and told once', async () => {
    // Each tick is a transaction that can't see the other's until it ends.
    // Without the lock both find one still to do, and it is never finished.
    for (let round = 0; round < 5; round++) {
      const { id, stageId } = await portal();
      const two = [await practice(stageId), await practice(stageId)];
      const member = await goneIn(id);
      const answers = await Promise.all(two.map((x) => tickOff(member, x)));
      expect(answers.flatMap((a) => a.finished)).toHaveLength(1);
      expect(await finishedOn(member, id)).not.toBeNull();
    }
  });

  it('stays finished when one is added, and is told again for neither', async () => {
    const { id, stageId } = await portal();
    const member = await goneIn(id);
    await tickOff(member, await practice(stageId));
    const day = await finishedOn(member, id);
    expect(day).not.toBeNull();

    const added = await practice(stageId);
    const [shelf] = await journey.listEnrolledCourses(member, orgId);
    expect(shelf?.progress).toMatchObject({
      done: 1,
      total: 2,
      status: 'completed',
    });

    expect((await tickOff(member, added)).finished).toEqual([]);
    expect(await finishedOn(member, id)).toEqual(day);
  });
});

describe('who may tick a practice off', () => {
  it.each([
    'for members',
    'free',
    'for followers',
  ])('a member, one in the portal that was %s, taken down since', async (kind) => {
    const { id, stageId } = await portal();
    const down =
      kind === 'for members'
        ? await membersOnly(stageId)
        : await practice(stageId, {
            isFree: kind === 'free',
            isFollowerGated: kind === 'for followers',
          });
    await takeDown(down);
    const member = await goneIn(id);

    expect(await access.mayTick(member, down)).toBe(true);
    expect((await tickOff(member, down)).finished).toHaveLength(1);

    expect(await access.mayTick(await person('none'), down)).toBe(false);
  });

  it('a member, one for the team that is on their path and does not open', async () => {
    const { stageId } = await portal();
    const team = await practice(stageId, { isFree: false, isTeamOnly: true });
    const member = await person();
    expect(await access.canView(member, team)).toBe(false);
    expect(await access.mayTick(member, team)).toBe(true);
    expect(await access.mayTick(await person('none'), team)).toBe(false);
  });

  it('nobody it is closed to: no membership, or one that has ended', async () => {
    const { stageId } = await portal();
    const gated = await membersOnly(stageId);
    expect(await access.mayTick(await person('none'), gated)).toBe(false);
    expect(await access.mayTick(await person('ended'), gated)).toBe(false);

    const member = await person();
    expect(await access.mayTick(member, gated)).toBe(true);
    await db
      .update(subscriptions)
      .set({ currentPeriodEnd: new Date(Date.now() - DAY) })
      .where(eq(subscriptions.userId, member));
    expect(await access.mayTick(member, gated)).toBe(false);
  });

  it('nobody, one that was never out or is gone, even in their portal', async () => {
    const { stageId } = await portal();
    const member = await person();
    for (const values of [
      { status: 'draft', publishedAt: null },
      { deletedAt: new Date() },
    ] as const) {
      expect(
        await access.mayTick(member, await practice(stageId, values))
      ).toBe(false);
    }
  });
});

describe('the card, the path and finished count the same practices', () => {
  /** The card's numbers and its next, beside what the path shows. */
  async function both(member: string, courseId: string) {
    const card = (await journey.listEnrolledJourneys(member, orgId)).find(
      (c) => c.courseId === courseId
    );
    const dashboard = await journey.getCourseDashboard(member, courseId);
    const ticked = new Set(dashboard?.completions.map((c) => c.contentId));
    const path = (dashboard?.stages ?? []).flatMap((s) => s.practices);
    return {
      card: card && {
        done: card.completedPractices,
        total: card.totalPractices,
        shown: card.practiceCount,
        next: card.nextPractice?.contentId ?? null,
        status: card.status,
      },
      path: {
        done: path.filter((p) => ticked.has(p.contentId)).length,
        total: path.length,
        shown: path.length,
        next: path.find((p) => !ticked.has(p.contentId))?.contentId ?? null,
      },
    };
  }

  it('with one taken down, one never out, and one in two stages', async () => {
    const { id, stageId } = await portal();
    await world.page(id);
    const second = await stage(id, 2);
    const twice = await practice(stageId);
    await world.hold(second, twice);
    const down = await practice(second);
    await takeDown(down);
    await practice(second, { status: 'draft', publishedAt: null });
    const member = await goneIn(id);

    const before = await both(member, id);
    expect(before.card).toEqual({ ...before.path, status: 'not-started' });
    expect(before.path).toMatchObject({ done: 0, total: 3, next: twice });

    await tickOff(member, twice);
    const partway = await both(member, id);
    expect(partway.card).toEqual({ ...partway.path, status: 'in-progress' });
    expect(partway.path).toMatchObject({ done: 2, total: 3, next: down });

    expect((await tickOff(member, down)).finished).toHaveLength(1);
    const after = await both(member, id);
    expect(after.card).toEqual({ ...after.path, status: 'completed' });
    expect(after.path).toMatchObject({ done: 3, total: 3, next: null });

    // To somebody who isn't in it, it is what is out today.
    const [open] = (await journey.listPublishedJourneys(orgId)).filter(
      (c) => c.courseId === id
    );
    expect(open?.practiceCount).toBe(2);
  });

  it('says completed with everything done, before its day is written', async () => {
    const { id, stageId } = await portal();
    await world.page(id);
    const member = await goneIn(id);
    await tick(member, await practice(stageId), '2026-05-05T10:00:00Z');
    await db
      .update(courseEnrollments)
      .set({ completedAt: null })
      .where(
        and(
          eq(courseEnrollments.userId, member),
          eq(courseEnrollments.courseId, id)
        )
      );
    expect((await both(member, id)).card?.status).toBe('completed');
  });
});
