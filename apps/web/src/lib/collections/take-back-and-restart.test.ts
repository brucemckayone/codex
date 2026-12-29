/**
 * Taking a practice back, and starting a piece again, in this browser: both
 * stores at once, the server after, an undo for each; and the same two done
 * on another device, heard from a read of the library or of a portal.
 *
 * Both stores are the real ones: what one hears from the other is the point.
 * Only TanStack's collection is a Map, as in progress.test.ts.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@tanstack/db', () => ({
  localStorageCollectionOptions: (options: unknown) => options,
  createCollection: ({ getKey }: { getKey: (item: unknown) => string }) => {
    const state = new Map<string, Record<string, unknown>>();
    return {
      state,
      insert: (item: Record<string, unknown>) =>
        state.set(getKey(item), structuredClone(item)),
      update: (
        key: string,
        write: (draft: Record<string, unknown>) => void
      ) => {
        const draft = structuredClone(state.get(key));
        if (!draft) throw new Error(`no row ${key}`);
        write(draft);
        state.set(key, draft);
      },
      delete: (key: string) => state.delete(key),
    };
  },
}));
vi.mock('$app/environment', () => ({ browser: true, dev: false }));

const server = vi.hoisted(() => ({
  savePlaybackProgress: vi.fn(),
  restartPlayback: vi.fn(),
  getUserLibrary: vi.fn(),
  markPracticeCompleted: vi.fn(),
  unmarkPracticeCompleted: vi.fn(),
}));
vi.mock('$lib/remote/library.remote', () => ({
  savePlaybackProgress: server.savePlaybackProgress,
  restartPlayback: server.restartPlayback,
  getUserLibrary: server.getUserLibrary,
  dismissFromContinue: vi.fn(),
  restoreToContinue: vi.fn(),
  unfinishPlayback: vi.fn(),
  getPlaybackProgress: vi.fn(),
  clearOrgHistory: vi.fn(),
}));
vi.mock('$lib/remote/journeys.remote', () => ({
  markPracticeCompleted: server.markPracticeCompleted,
  unmarkPracticeCompleted: server.unmarkPracticeCompleted,
}));

const { clearUserScopedState, reconcileStateOwner } = await import(
  '$lib/client/user-scoped-state'
);
const {
  libraryCollection,
  libraryNeedsRead,
  loadLibraryFromServer,
  markLibrarySent,
} = await import('./library');
const {
  clearAllProgress,
  getProgress,
  getUnsyncedCompletions,
  getUnsyncedProgress,
  learnPlace,
  loadCourseCompletionsFromServer,
  markFinished,
  markPracticeComplete,
  progressCollection,
  startAgain,
  syncCompletionsToServer,
  syncProgressToServer,
  takeBackPractice,
  updateLocalProgress,
} = await import('./progress');

const ID = 'aaaaaaaa-0000-4000-8000-000000000001';
const MARCH = '2026-03-04T10:00:00.000Z';

/** The piece as the library has it, with this progress. */
const row = (progress: Record<string, unknown> | null) => ({
  content: { id: ID, organizationId: 'o1' },
  progress: progress && {
    positionSeconds: 0,
    durationSeconds: 600,
    completed: false,
    percentComplete: 0,
    updatedAt: MARCH,
    practiceCompletedAt: null,
    dismissedAt: null,
    restarts: 0,
    ...progress,
  },
});
const libraryHolds = (progress: Record<string, unknown>) =>
  libraryCollection?.insert(row(progress) as never);
const inLibrary = () => libraryCollection?.state.get(ID)?.progress;
/** A whole read of the library answers this row. */
async function libraryReads(progress: Record<string, unknown> | null) {
  const answer = {
    items: [row(progress)],
    pagination: { totalPages: 1 },
  };
  server.getUserLibrary.mockReturnValue(
    Object.assign(Promise.resolve(answer), { ready: false, loading: true })
  );
  expect(await loadLibraryFromServer()).toBe(true);
}
/** Played here to minute 8 of 10, and the server has it. */
async function playedToMinute8() {
  updateLocalProgress(ID, 480, 600);
  server.savePlaybackProgress.mockResolvedValueOnce({
    kept: true,
    positionSeconds: 480,
    completed: false,
    restarts: 0,
  });
  await syncProgressToServer();
  server.savePlaybackProgress.mockClear();
}
const tickedAndSent = async () => {
  server.markPracticeCompleted.mockResolvedValueOnce({ completedAt: MARCH });
  await markPracticeComplete(ID, 'auto');
  server.markPracticeCompleted.mockClear();
};

beforeEach(() => {
  clearAllProgress();
  libraryCollection?.state.clear();
  for (const spy of Object.values(server)) spy.mockReset();
  server.savePlaybackProgress.mockResolvedValue(null);
  server.markPracticeCompleted.mockResolvedValue({ completedAt: MARCH });
  server.unmarkPracticeCompleted.mockResolvedValue({ ok: true });
  server.restartPlayback.mockResolvedValue({ ok: true, restarts: 1 });
});

describe('taking a practice back', () => {
  it('goes here at once, in both stores, then on the server', async () => {
    await tickedAndSent();
    libraryHolds({ practiceCompletedAt: MARCH });
    const asked = takeBackPractice(ID);
    expect(getProgress(ID)?.practiceCompletedAt).toBeNull();
    expect(inLibrary()?.practiceCompletedAt).toBeNull();
    expect(await asked).toEqual(expect.any(Function));
    expect(server.unmarkPracticeCompleted).toHaveBeenCalledWith({
      contentId: ID,
    });
    // And nothing here is left that would put it back.
    await syncCompletionsToServer();
    expect(server.markPracticeCompleted).not.toHaveBeenCalled();
  });

  it('waits for a tick still on its way, which would arrive after it', async () => {
    let land: (tick: unknown) => void = () => {};
    server.markPracticeCompleted.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          land = resolve;
        })
    );
    void markPracticeComplete(ID);
    const asked = takeBackPractice(ID);
    await Promise.resolve();
    expect(server.unmarkPracticeCompleted).not.toHaveBeenCalled();
    land({ completedAt: MARCH });
    await asked;
    expect(server.unmarkPracticeCompleted).toHaveBeenCalledTimes(1);
    // The tick landing meanwhile does not bring it back here.
    expect(getProgress(ID)?.practiceCompletedAt).toBeNull();
  });

  it('is sent again never, when it was ticked offline', async () => {
    server.markPracticeCompleted.mockRejectedValue(new Error('offline'));
    await markPracticeComplete(ID);
    expect(getUnsyncedCompletions()).toHaveLength(1);
    await takeBackPractice(ID);
    expect(getUnsyncedCompletions()).toHaveLength(0);
  });

  it.each([
    ['refuses', () => Promise.resolve({ ok: false, why: 'busy' })],
    ['cannot be reached', () => Promise.reject(new Error('offline'))],
  ])('stands in both stores when the server %s', async (_how, answer) => {
    await tickedAndSent();
    libraryHolds({ practiceCompletedAt: MARCH });
    const before = getProgress(ID);
    server.unmarkPracticeCompleted.mockImplementationOnce(answer);
    expect(await takeBackPractice(ID)).toBeNull();
    expect(getProgress(ID)).toEqual(before);
    expect(inLibrary()?.practiceCompletedAt).toBe(MARCH);
  });

  it('undone, it is back on the day it had, here and on the server', async () => {
    await tickedAndSent();
    libraryHolds({ practiceCompletedAt: MARCH });
    const undo = await takeBackPractice(ID);
    expect(await undo?.()).toBe(true);
    expect(server.markPracticeCompleted.mock.calls).toEqual([
      [{ contentId: ID, source: 'auto', completedAt: MARCH }],
    ]);
    expect(getProgress(ID)?.practiceCompletedAt).toBe(MARCH);
    expect(inLibrary()?.practiceCompletedAt).toBe(MARCH);
  });

  it('ticked elsewhere, and only in the library here: it goes, and comes back on its day', async () => {
    libraryHolds({ practiceCompletedAt: MARCH });
    const undo = await takeBackPractice(ID);
    expect(inLibrary()?.practiceCompletedAt).toBeNull();
    await undo?.();
    expect(server.markPracticeCompleted.mock.calls[0]?.[0]).toMatchObject({
      completedAt: MARCH,
    });
    expect(inLibrary()?.practiceCompletedAt).toBe(MARCH);
  });

  it('one never played, too: it goes from its row, and comes back on its day', async () => {
    libraryCollection?.insert({
      ...row(null),
      practiceCompletedAt: MARCH,
    } as never);
    const held = () => libraryCollection?.state.get(ID);
    const undo = await takeBackPractice(ID);
    expect(held()).toMatchObject({ practiceCompletedAt: null, progress: null });
    expect(await undo?.()).toBe(true);
    expect(server.markPracticeCompleted.mock.calls[0]?.[0]).toMatchObject({
      completedAt: MARCH,
    });
    expect(held()).toMatchObject({
      practiceCompletedAt: MARCH,
      progress: null,
    });
  });

  it('an undo the server refuses leaves it taken back', async () => {
    await tickedAndSent();
    const undo = await takeBackPractice(ID);
    server.markPracticeCompleted.mockRejectedValueOnce(new Error('offline'));
    expect(await undo?.()).toBe(false);
    expect(getProgress(ID)?.practiceCompletedAt).toBeNull();
    expect(getUnsyncedCompletions()).toHaveLength(0);
  });
});

describe('a practice taken back on another device', () => {
  it('goes here too, on the next read of the library', async () => {
    await tickedAndSent();
    await new Promise((resolve) => setTimeout(resolve, 5));
    await libraryReads({ practiceCompletedAt: null });
    expect(getProgress(ID)?.practiceCompletedAt).toBeNull();
  });

  it.each([
    [
      'goes here too when it was never played',
      { practiceCompletedAt: null },
      null,
    ],
    ['stays when an older worker does not say', {}, MARCH],
  ])('%s', async (_how, says, left) => {
    await tickedAndSent();
    await new Promise((resolve) => setTimeout(resolve, 5));
    server.getUserLibrary.mockReturnValue(
      Object.assign(
        Promise.resolve({
          items: [{ ...row(null), ...says }],
          pagination: { totalPages: 1 },
        }),
        { ready: false, loading: true }
      )
    );
    expect(await loadLibraryFromServer()).toBe(true);
    expect(getProgress(ID)?.practiceCompletedAt).toBe(left);
  });

  it('but not one ticked while that read was on its way', async () => {
    const answer = {
      items: [row({ practiceCompletedAt: null })],
      pagination: { totalPages: 1 },
    };
    let settle: (value: unknown) => void = () => {};
    const read = new Promise((resolve) => {
      settle = resolve;
    });
    server.getUserLibrary.mockReturnValue(
      Object.assign(read, { ready: false, loading: true })
    );
    const reading = loadLibraryFromServer();
    await tickedAndSent();
    settle(answer);
    await reading;
    expect(getProgress(ID)?.practiceCompletedAt).toBe(MARCH);
  });

  it('nor one the server has not been sent', async () => {
    server.markPracticeCompleted.mockRejectedValue(new Error('offline'));
    await markPracticeComplete(ID);
    await libraryReads({ practiceCompletedAt: null });
    expect(getProgress(ID)?.practiceCompletedAt).toEqual(expect.any(String));
  });

  it.each([
    ['goes when the portal was read after it', '2026-03-05T00:00:00Z', null],
    ['stays when it was read before it', '2026-03-03T00:00:00Z', MARCH],
  ])('%s, on the inside', async (_how, at, left) => {
    await tickedAndSent();
    loadCourseCompletionsFromServer([], { of: [ID], at });
    expect(getProgress(ID)?.practiceCompletedAt).toBe(left);
  });

  it('stays when it has not been sent yet, however late the portal was read', async () => {
    server.markPracticeCompleted.mockRejectedValue(new Error('offline'));
    await markPracticeComplete(ID);
    loadCourseCompletionsFromServer([], { of: [ID], at: '2099-01-01' });
    expect(getProgress(ID)?.practiceCompletedAt).toEqual(expect.any(String));
    expect(getUnsyncedCompletions()).toHaveLength(1);
  });

  it('stays when the portal read is about other practices', async () => {
    await tickedAndSent();
    loadCourseCompletionsFromServer([], { of: ['other'], at: '2027-01-01' });
    expect(getProgress(ID)?.practiceCompletedAt).toBe(MARCH);
  });
});

// Every page asks the play store what is finished; the library is the only
// read that has all of it, whichever browser it was finished in.
describe('a piece finished in another browser', () => {
  const FINISHED = {
    positionSeconds: 600,
    completed: true,
    percentComplete: 100,
  };
  const LATER = '2099-01-01T10:00:00.000Z';

  it('is finished here once the library is read, on the day it was', async () => {
    await libraryReads(FINISHED);
    expect(getProgress(ID)).toMatchObject({
      ...FINISHED,
      durationSeconds: 600,
      updatedAt: MARCH,
    });
  });

  it('so is a practice ticked there and never played', async () => {
    await libraryReads({ practiceCompletedAt: MARCH });
    expect(getProgress(ID)).toMatchObject({
      completed: false,
      practiceCompletedAt: MARCH,
    });
    expect(getUnsyncedCompletions()).toHaveLength(0);
  });

  it('one only begun there is not taken in: the pages are told of it', async () => {
    await libraryReads({ positionSeconds: 120, percentComplete: 20 });
    expect(getProgress(ID)).toBeNull();
  });

  it('is never sent back, and after Start again only the new play is', async () => {
    await libraryReads({ ...FINISHED, practiceCompletedAt: MARCH });
    await Promise.all([syncProgressToServer(), syncCompletionsToServer()]);
    expect(await startAgain(ID)).toEqual(expect.any(Function));
    await Promise.all([syncProgressToServer(), syncCompletionsToServer()]);
    expect(server.savePlaybackProgress).not.toHaveBeenCalled();
    expect(server.markPracticeCompleted).not.toHaveBeenCalled();

    updateLocalProgress(ID, 30, 600);
    await syncProgressToServer();
    expect(server.savePlaybackProgress).toHaveBeenCalledTimes(1);
    expect(server.savePlaybackProgress).toHaveBeenCalledWith(
      expect.objectContaining({ positionSeconds: 30, restarts: 1 })
    );
  });

  it('is taken in over an older play here that was sent', async () => {
    await playedToMinute8();
    await libraryReads({ ...FINISHED, updatedAt: LATER });
    expect(getProgress(ID)).toMatchObject({ ...FINISHED, updatedAt: LATER });
    expect(getUnsyncedProgress()).toHaveLength(0);
  });

  it('does not write over a newer play here, sent or not', async () => {
    updateLocalProgress(ID, 480, 600);
    await libraryReads({ ...FINISHED, updatedAt: LATER });
    expect(getProgress(ID)).toMatchObject({ positionSeconds: 480 });
    expect(getUnsyncedProgress()).toHaveLength(1);

    await playedToMinute8();
    await libraryReads(FINISHED);
    expect(getProgress(ID)).toMatchObject({
      positionSeconds: 480,
      completed: false,
    });
  });

  it('is not left for whoever signs in next, nor is a read still on its way', async () => {
    await libraryReads(FINISHED);
    let settle = (_: unknown) => {};
    server.getUserLibrary.mockReturnValue(
      Object.assign(
        new Promise((resolve) => {
          settle = resolve;
        }),
        { ready: false, loading: true }
      )
    );
    const theirs = loadLibraryFromServer();
    clearUserScopedState();
    expect(progressCollection?.state.size).toBe(0);
    settle({ items: [row(FINISHED)], pagination: { totalPages: 1 } });
    expect(await theirs).toBe(false);
    expect(progressCollection?.state.size).toBe(0);
    expect(libraryCollection?.state.size).toBe(0);
  });
});

/**
 * Signing in moves on with no new document: the page asks for the library as
 * it mounts, and only then does the root layout see who came and empty this
 * browser (`reconcileStateOwner`). So: asked, then emptied, then answered.
 */
describe('a read on its way when the person changes', () => {
  const HERS = 'aaaaaaaa-0000-4000-8000-00000000000a';
  const HIS = 'aaaaaaaa-0000-4000-8000-00000000000b';
  const held = () => [...(libraryCollection?.state.keys() ?? [])];

  /**
   * Kit's query, as the loader meets it: one for everybody who asks, which
   * keeps its answer until it is told to refresh. `asked` is every request.
   */
  function keptQuery() {
    const asked: ((id: string) => void)[] = [];
    let ready = false;
    let loading = false;
    let now: Promise<unknown>;
    const ask = () => {
      loading = true;
      now = new Promise((resolve) => {
        asked.push((id) => {
          ready = true;
          loading = false;
          const items = [{ ...row(null), content: { id } }];
          resolve({ items, pagination: { totalPages: 1 } });
        });
      });
      return now;
    };
    const query = new Proxy(
      {},
      {
        get: (_, key) => {
          if (key === 'ready') return ready;
          if (key === 'loading') return loading;
          if (key === 'refresh') return ask;
          if (key === 'then') return now.then.bind(now);
          return undefined;
        },
      }
    );
    server.getUserLibrary.mockImplementation(() => {
      if (!ready && !loading) void ask();
      return query;
    });
    return asked;
  }
  const settled = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(() => {
    localStorage.clear();
  });

  it('is asked anew for who has just signed in, and that is kept', async () => {
    const asked = keptQuery();
    const read = loadLibraryFromServer();
    expect(reconcileStateOwner('hers')).toBe('claimed');
    asked[0]('from-before');
    await settled();
    expect(held()).toEqual([]);
    expect(asked).toHaveLength(2);
    asked[1](HERS);
    expect(await read).toBe(true);
    expect(held()).toEqual([HERS]);
  });

  it('two that ask at once (the page and the Menu) make one new request', async () => {
    const asked = keptQuery();
    const both = Promise.all([
      loadLibraryFromServer(),
      loadLibraryFromServer(),
    ]);
    reconcileStateOwner('hers');
    asked[0]('from-before');
    await settled();
    expect(asked).toHaveLength(2);
    asked[1](HERS);
    expect(await both).toEqual([true, true]);
    expect(held()).toEqual([HERS]);
  });

  it('one leaves and another comes: only the other’s is kept', async () => {
    reconcileStateOwner('hers');
    const asked = keptQuery();
    const read = loadLibraryFromServer();
    clearUserScopedState();
    expect(reconcileStateOwner('his')).toBe('claimed');
    asked[0](HERS);
    await settled();
    expect(held()).toEqual([]);
    asked[1](HIS);
    expect(await read).toBe(true);
    expect(held()).toEqual([HIS]);
  });

  it('signed out, with nobody here since: nothing is asked and nothing kept', async () => {
    reconcileStateOwner('hers');
    const asked = keptQuery();
    const read = loadLibraryFromServer();
    clearUserScopedState();
    asked[0](HERS);
    expect(await read).toBe(false);
    expect(asked).toHaveLength(1);
    expect(held()).toEqual([]);
  });

  it('is asked anew once: changed again on the way, nothing is kept', async () => {
    const asked = keptQuery();
    const read = loadLibraryFromServer();
    reconcileStateOwner('hers');
    asked[0]('from-before');
    await settled();
    expect(reconcileStateOwner('his')).toBe('switched');
    asked[1](HERS);
    expect(await read).toBe(false);
    expect(asked).toHaveLength(2);
    expect(held()).toEqual([]);
  });

  it('what was played before the new read is in it, and after it is not', async () => {
    const asked = keptQuery();
    const read = loadLibraryFromServer();
    reconcileStateOwner('hers');
    markLibrarySent();
    asked[0]('from-before');
    await settled();
    asked[1](HERS);
    await read;
    expect(libraryNeedsRead()).toBe(false);

    const again = loadLibraryFromServer();
    markLibrarySent();
    asked[2](HERS);
    await again;
    expect(libraryNeedsRead()).toBe(true);
  });
});

describe('starting a piece again', () => {
  it('goes to the start here at once, in both stores, and stays finished if it was', async () => {
    libraryHolds({
      positionSeconds: 600,
      completed: true,
      percentComplete: 100,
    });
    updateLocalProgress(ID, 600, 600);
    const day = inLibrary()?.updatedAt;
    const asked = startAgain(ID);
    expect(getProgress(ID)).toMatchObject({
      positionSeconds: 0,
      percentComplete: 0,
      completed: true,
    });
    // On the day it was last played: starting again is not a play.
    expect(inLibrary()).toMatchObject({
      positionSeconds: 0,
      completed: true,
      updatedAt: day,
    });
    // Nothing of the old run is left to send.
    expect(getUnsyncedProgress()).toHaveLength(0);
    expect(await asked).toEqual(expect.any(Function));
    expect(getProgress(ID)?.restarts).toBe(1);
  });

  it('what is played from there is saved as this run', async () => {
    await playedToMinute8();
    await startAgain(ID);
    updateLocalProgress(ID, 30, 600);
    await syncProgressToServer();
    expect(server.savePlaybackProgress).toHaveBeenCalledWith(
      expect.objectContaining({ positionSeconds: 30, restarts: 1 })
    );
  });

  it('stands where it was when the server cannot be told', async () => {
    libraryHolds({ positionSeconds: 480, percentComplete: 80 });
    await playedToMinute8();
    const before = getProgress(ID);
    server.restartPlayback.mockRejectedValueOnce(new Error('offline'));
    expect(await startAgain(ID)).toBeNull();
    expect(getProgress(ID)).toEqual(before);
    expect(inLibrary()?.positionSeconds).toBe(480);
  });

  it('undone, the old place is saved again, as the run it is in now', async () => {
    libraryHolds({ positionSeconds: 480, percentComplete: 80 });
    await playedToMinute8();
    const undo = await startAgain(ID);
    expect(await undo?.()).toBe(true);
    expect(server.savePlaybackProgress.mock.calls).toEqual([
      [
        {
          contentId: ID,
          positionSeconds: 480,
          durationSeconds: 600,
          restarts: 1,
        },
      ],
    ]);
    expect(getProgress(ID)).toMatchObject({
      positionSeconds: 480,
      restarts: 1,
    });
    expect(inLibrary()?.positionSeconds).toBe(480);
  });

  it('a piece this browser never held: the card says where it was', async () => {
    const undo = await startAgain(ID, {
      positionSeconds: 240,
      durationSeconds: 600,
    });
    server.savePlaybackProgress.mockResolvedValueOnce({
      kept: false,
      positionSeconds: 0,
      completed: false,
      restarts: 1,
    });
    await undo?.();
    // Its row went with the undo, so the first try is refused, and the count
    // that refusal brought is used at once.
    expect(server.savePlaybackProgress.mock.calls.map(([c]) => c)).toEqual([
      expect.objectContaining({ positionSeconds: 240, restarts: 0 }),
      expect.objectContaining({ positionSeconds: 240, restarts: 1 }),
    ]);
  });
});

describe('a piece started again on another device', () => {
  const NOT_KEPT = {
    kept: false,
    positionSeconds: 0,
    completed: false,
    restarts: 1,
  };

  it('a place sent late is not kept, and gives way here', async () => {
    updateLocalProgress(ID, 480, 600);
    server.savePlaybackProgress.mockResolvedValueOnce(NOT_KEPT);
    await syncProgressToServer();
    expect(getProgress(ID)).toMatchObject({
      positionSeconds: 0,
      percentComplete: 0,
      restarts: 1,
    });
    expect(getUnsyncedProgress()).toHaveLength(0);
  });

  it('played on meanwhile: that place is sent next, as the run it is in now', async () => {
    updateLocalProgress(ID, 30, 600);
    server.savePlaybackProgress.mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      updateLocalProgress(ID, 60, 600);
      return NOT_KEPT;
    });
    await syncProgressToServer();
    expect(getProgress(ID)).toMatchObject({ positionSeconds: 60, restarts: 1 });
    await syncProgressToServer();
    expect(server.savePlaybackProgress).toHaveBeenLastCalledWith(
      expect.objectContaining({ positionSeconds: 60, restarts: 1 })
    );
  });

  it('is at the start here too, on the next read of the library', async () => {
    await playedToMinute8();
    await libraryReads({ positionSeconds: 0, restarts: 1 });
    expect(getProgress(ID)).toMatchObject({ positionSeconds: 0, restarts: 1 });
  });

  it('a place further on in the same run stays', async () => {
    await playedToMinute8();
    learnPlace(ID, { positionSeconds: 100, completed: false, restarts: 0 });
    expect(getProgress(ID)?.positionSeconds).toBe(480);
  });

  it('an older worker says nothing of it, and nothing moves', async () => {
    updateLocalProgress(ID, 480, 600);
    await syncProgressToServer();
    learnPlace(ID, { positionSeconds: 0, completed: false });
    expect(getProgress(ID)?.positionSeconds).toBe(480);
    expect(getUnsyncedProgress()).toHaveLength(0);
  });

  it('marked as finished here: it is, in the run it is in now', async () => {
    await playedToMinute8();
    server.savePlaybackProgress.mockResolvedValueOnce(NOT_KEPT);
    await markFinished(ID, 600, {
      positionSeconds: 480,
      durationSeconds: 600,
      updatedAt: MARCH,
    });
    expect(
      server.savePlaybackProgress.mock.calls.map(([c]) => c.restarts)
    ).toEqual([0, 1]);
    expect(getProgress(ID)?.completed).toBe(true);
    expect(progressCollection?.state.size).toBe(1);
  });
});
