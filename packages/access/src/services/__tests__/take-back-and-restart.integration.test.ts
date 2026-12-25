/**
 * Taking a practice back, and starting a piece again: the two things somebody
 * does to a record that otherwise only ever moves forward.
 *
 * Real DB. Every row hangs off this file's own organisations and people.
 */
import { practiceCompletions, videoPlayback } from '@codex/database/schema';
import { and, eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { unfinishPortals } from '../portal-finished';
import { portalWorld } from './helpers/portal-world';

const world = await portalWorld();
const { db, journey, access, orgId } = world;
const { person, portal, practice, rows } = world;

afterAll(() => world.clear());

const tickOff = (userId: string, contentId: string, on?: Date) =>
  journey.recordPracticeCompletion(userId, contentId, 'manual', on);
const goneIn = async (...courseIds: string[]) => {
  const member = await person();
  for (const id of courseIds) await journey.enterPortal(member, id);
  return member;
};
const finishedOn = async (userId: string, courseId: string) =>
  (await rows(userId, courseId))[0]?.completedAt ?? null;
const tickOf = async (userId: string, contentId: string) =>
  (
    await db
      .select()
      .from(practiceCompletions)
      .where(
        and(
          eq(practiceCompletions.userId, userId),
          eq(practiceCompletions.contentId, contentId)
        )
      )
  )[0] ?? null;

describe('taking a practice back', () => {
  it('takes the finished day off every portal of theirs that holds it, and nobody else’s', async () => {
    const a = await portal();
    const b = await portal();
    const other = await portal();
    const shared = await practice(a.stageId);
    await world.hold(b.stageId, shared);
    const elsewhere = await practice(other.stageId);
    const member = await goneIn(a.id, b.id, other.id);
    const friend = await goneIn(a.id);
    await tickOff(member, shared);
    await tickOff(member, elsewhere);
    await tickOff(friend, shared);
    for (const { id } of [a, b, other])
      expect(await finishedOn(member, id)).not.toBeNull();

    expect(await journey.takeBackPractice(member, shared)).toBe(true);

    expect(await tickOf(member, shared)).toBeNull();
    expect(await finishedOn(member, a.id)).toBeNull();
    expect(await finishedOn(member, b.id)).toBeNull();
    expect(await finishedOn(member, other.id)).not.toBeNull();
    expect(await tickOf(friend, shared)).not.toBeNull();
    expect(await finishedOn(friend, a.id)).not.toBeNull();
  });

  it('with one added since: putting the old one back does not finish it again', async () => {
    const { id, stageId } = await portal();
    const old = await practice(stageId);
    const member = await goneIn(id);
    await tickOff(member, old);
    const added = await practice(stageId);
    expect(await finishedOn(member, id)).not.toBeNull();

    await journey.takeBackPractice(member, old);
    expect((await tickOff(member, old)).finished).toEqual([]);
    expect(await finishedOn(member, id)).toBeNull();

    expect((await tickOff(member, added)).finished).toHaveLength(1);
    expect(await finishedOn(member, id)).not.toBeNull();
  });

  it('undone, it is back on its own day, and so is the portal', async () => {
    const { id, stageId } = await portal();
    const one = await practice(stageId);
    const member = await goneIn(id);
    const march = new Date('2026-03-04T10:00:00Z');
    await tickOff(member, one, march);
    expect(await finishedOn(member, id)).toEqual(march);

    await journey.takeBackPractice(member, one);
    await tickOff(member, one, march);
    expect((await tickOf(member, one))?.completedAt).toEqual(march);
    expect(await finishedOn(member, id)).toEqual(march);
  });

  it('a day still to come counts as now', async () => {
    const { stageId } = await portal();
    const one = await practice(stageId);
    const member = await person();
    await tickOff(member, one, new Date(Date.now() + 86_400_000));
    expect(
      (await tickOf(member, one))?.completedAt.getTime()
    ).toBeLessThanOrEqual(Date.now());
  });

  it('is no mistake when there is none, and changes nothing', async () => {
    const { id, stageId } = await portal();
    const one = await practice(stageId);
    const member = await goneIn(id);
    const before = await rows(member, id);
    expect(await journey.takeBackPractice(member, one)).toBe(false);
    expect(await rows(member, id)).toEqual(before);
  });

  it('at once with the last one ticked, in two tabs: it is not finished', async () => {
    const { id, stageId } = await portal();
    const [one, last] = [await practice(stageId), await practice(stageId)];
    const member = await goneIn(id);
    await tickOff(member, one);

    // Held open where the two really collide: the first tick is gone, but not
    // yet for anybody else. The last one is ticked now. It has to wait, though
    // there is no day here to clear: it would still see the first as done, and
    // write a day for a portal with one to do.
    let ticking: ReturnType<typeof tickOff> | undefined;
    let answered = false;
    await db.transaction(async (tx) => {
      await tx
        .delete(practiceCompletions)
        .where(
          and(
            eq(practiceCompletions.userId, member),
            eq(practiceCompletions.contentId, one)
          )
        );
      await unfinishPortals(tx, member, [id]);
      ticking = tickOff(member, last).finally(() => {
        answered = true;
      });
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(answered).toBe(false);
    });
    expect((await ticking)?.finished).toEqual([]);
    expect(await finishedOn(member, id)).toBeNull();
  });

  it('a film played to its end is still finished: that was played, not ticked', async () => {
    const { stageId } = await portal();
    const film = await practice(stageId);
    const member = await person();
    await access.savePlaybackProgress(member, {
      contentId: film,
      positionSeconds: 600,
      durationSeconds: 600,
      completed: true,
    });
    await tickOff(member, film);
    await journey.takeBackPractice(member, film);
    expect(await place(member, film)).toMatchObject({
      completed: true,
      positionSeconds: 600,
    });
  });
});

const place = (userId: string, contentId: string) =>
  access.getPlaybackProgress(userId, { contentId });
const save = (
  userId: string,
  contentId: string,
  positionSeconds: number,
  restarts?: number
) =>
  access.savePlaybackProgress(userId, {
    contentId,
    positionSeconds,
    durationSeconds: 600,
    completed: false,
    restarts,
  });
const piece = async () => practice((await portal()).stageId);

describe('starting a piece again', () => {
  it('goes to the start, and a save from before it does not bring the old place back', async () => {
    const film = await piece();
    const member = await person();
    expect(await save(member, film, 480, 0)).toEqual({
      kept: true,
      positionSeconds: 480,
      completed: false,
      restarts: 0,
    });

    expect(await access.restartPlayback(member, film)).toEqual({
      restarts: 1,
      written: true,
    });
    expect(await place(member, film)).toMatchObject({
      positionSeconds: 0,
      restarts: 1,
    });

    // The laptop that was offline wakes, and sends its minute 8.
    expect(await save(member, film, 480, 0)).toEqual({
      kept: false,
      positionSeconds: 0,
      completed: false,
      restarts: 1,
    });
    expect((await place(member, film))?.positionSeconds).toBe(0);

    // Playing on from the start is kept, and still only moves forward.
    expect(await save(member, film, 30, 1)).toMatchObject({
      kept: true,
      positionSeconds: 30,
    });
    expect(await save(member, film, 10, 1)).toMatchObject({
      kept: true,
      positionSeconds: 30,
    });
  });

  it('an older page, which sends no count, is kept as it is today', async () => {
    const film = await piece();
    const member = await person();
    await save(member, film, 480);
    await access.restartPlayback(member, film);
    expect(await save(member, film, 90)).toMatchObject({
      kept: true,
      positionSeconds: 90,
      restarts: 1,
    });
  });

  it('a save that is not kept writes nothing: not the finish, nor the removal from Continue', async () => {
    const film = await piece();
    const member = await person();
    await save(member, film, 100, 0);
    await access.restartPlayback(member, film);
    await access.dismissFromContinue(member, film);
    const before = await db.query.videoPlayback.findFirst({
      where: and(
        eq(videoPlayback.userId, member),
        eq(videoPlayback.contentId, film)
      ),
    });
    expect(await save(member, film, 600, 0)).toMatchObject({
      kept: false,
      completed: false,
    });
    expect(
      await db.query.videoPlayback.findFirst({
        where: and(
          eq(videoPlayback.userId, member),
          eq(videoPlayback.contentId, film)
        ),
      })
    ).toEqual(before);
  });

  it('a finished one stays finished, on its day, and its tick stays', async () => {
    const film = await piece();
    const member = await person();
    await save(member, film, 600, 0);
    await tickOff(member, film);
    const before = await place(member, film);
    await access.restartPlayback(member, film);
    expect(await place(member, film)).toEqual({
      ...before,
      positionSeconds: 0,
      restarts: 1,
    });
    expect(await tickOf(member, film)).not.toBeNull();
  });

  it('leaves everybody else where they are, and one never begun', async () => {
    const film = await piece();
    const [member, friend] = [await person(), await person()];
    await save(friend, film, 200, 0);
    expect(await access.restartPlayback(member, film)).toEqual({
      restarts: 0,
      written: false,
    });
    expect(await place(member, film)).toBeNull();
    expect(await place(friend, film)).toMatchObject({
      positionSeconds: 200,
      restarts: 0,
    });
  });

  it('counts each time, and the library and the inside say how often', async () => {
    const { id, stageId } = await portal();
    const film = await practice(stageId);
    const member = await goneIn(id);
    await save(member, film, 100, 0);
    await Promise.all([
      access.restartPlayback(member, film),
      access.restartPlayback(member, film),
    ]);
    const { items } = await access.listUserLibrary(member, {
      page: 1,
      limit: 100,
      organizationId: orgId,
      filter: 'all',
      sortBy: 'recent',
      contentType: 'all',
      accessType: 'all',
      search: '',
    });
    const row = items.find((i) => i.content.id === film);
    expect(row?.progress).toMatchObject({ positionSeconds: 0, restarts: 2 });

    const dashboard = await journey.getCourseDashboard(member, id);
    const slug = dashboard?.stages[0]?.practices[0]?.slug ?? '';
    expect(await journey.getInCoursePractice(member, id, slug)).toMatchObject({
      initialProgressSeconds: 0,
      restarts: 2,
    });
  });
});
