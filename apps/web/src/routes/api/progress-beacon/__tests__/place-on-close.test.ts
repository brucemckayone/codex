// @vitest-environment node

/**
 * The place sent as a tab closes or a person signs out, from the browser's
 * store through the beacon to the worker's save. It is the second way a place
 * reaches the server, so it has to say how often the piece had been started
 * again, as the first does: a laptop closed on minute 8 must not undo a
 * restart made since on a phone.
 *
 * The store, the beacon and the route are the real ones. The worker is one row
 * with its rule (a lower count is not kept; no count at all is), which
 * `take-back-and-restart.integration.test.ts` in @codex/access pins.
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
vi.mock('$lib/remote/library.remote', () => ({
  savePlaybackProgress: vi.fn(),
  restartPlayback: vi.fn(),
  getUserLibrary: vi.fn(),
  dismissFromContinue: vi.fn(),
  restoreToContinue: vi.fn(),
  unfinishPlayback: vi.fn(),
  getPlaybackProgress: vi.fn(),
  clearOrgHistory: vi.fn(),
}));
vi.mock('$lib/remote/journeys.remote', () => ({
  markPracticeCompleted: vi.fn(),
  unmarkPracticeCompleted: vi.fn(),
}));

/** The person's place on the server. */
const row = { positionSeconds: 0, restarts: 0 };
const saveProgress = vi.hoisted(() => vi.fn());
vi.mock('$lib/server/api', () => ({
  createServerApi: () => ({ access: { saveProgress } }),
}));

const { clearAllProgress, learnPlace, updateLocalProgress } = await import(
  '$lib/collections/progress'
);
const { sendUnsyncedProgressNow } = await import(
  '$lib/collections/progress-sync'
);
const { POST } = await import('../+server');

const ID = 'aaaaaaaa-0000-4000-8000-000000000001';

/** Hand the route what the browser queued; what it answers. */
async function arrive(body: BodyInit): Promise<Response> {
  return POST({
    request: new Request('http://marrow.lvh.me:3000/api/progress-beacon', {
      method: 'POST',
      body,
    }),
    platform: undefined,
    cookies: {},
  } as never);
}
/** Close the tab: what the beacon carried, once it has arrived. */
async function closeTheTab(): Promise<unknown> {
  const queued: Blob[] = [];
  vi.stubGlobal('navigator', {
    sendBeacon: (_to: string, blob: Blob) => queued.push(blob) > 0,
  });
  sendUnsyncedProgressNow();
  const [blob] = queued;
  if (!blob) throw new Error('nothing was sent');
  expect((await arrive(blob)).status).toBe(200);
  return JSON.parse(await blob.text());
}

beforeEach(() => {
  clearAllProgress();
  Object.assign(row, { positionSeconds: 0, restarts: 0 });
  saveProgress
    .mockReset()
    .mockImplementation(
      async (
        _id: string,
        sent: { positionSeconds: number; restarts?: number }
      ) => {
        const kept =
          sent.restarts === undefined || sent.restarts >= row.restarts;
        if (kept) row.positionSeconds = sent.positionSeconds;
        return { kept, ...row, completed: false };
      }
    );
});

describe('the place sent as the tab closes', () => {
  it('from before the piece was started again elsewhere: is not kept', async () => {
    updateLocalProgress(ID, 480, 1200);
    row.restarts = 1; // on the phone, while this laptop was offline

    expect(await closeTheTab()).toEqual([
      {
        contentId: ID,
        positionSeconds: 480,
        durationSeconds: 1200,
        restarts: 0,
      },
    ]);
    expect(saveProgress).toHaveBeenCalledWith(
      ID,
      expect.objectContaining({ positionSeconds: 480, restarts: 0 })
    );
    expect(row.positionSeconds).toBe(0);
  });

  it('from after it, where this browser has been told: is kept', async () => {
    updateLocalProgress(ID, 480, 1200);
    row.restarts = 1;
    learnPlace(ID, { positionSeconds: 0, durationSeconds: 1200, restarts: 1 });
    updateLocalProgress(ID, 60, 1200);
    expect(await closeTheTab()).toMatchObject([{ restarts: 1 }]);
    expect(row.positionSeconds).toBe(60);
  });

  it('from an older page still open, with no count: is kept, as today', async () => {
    row.restarts = 1;
    const place = {
      contentId: ID,
      positionSeconds: 480,
      durationSeconds: 1200,
    };
    expect((await arrive(JSON.stringify([place]))).status).toBe(200);
    expect(row.positionSeconds).toBe(480);
  });

  it.each([
    -1,
    1.5,
    '1',
    null,
  ])('with %j for a count: is refused', async (restarts) => {
    const place = {
      contentId: ID,
      positionSeconds: 480,
      durationSeconds: 1200,
      restarts,
    };
    expect((await arrive(JSON.stringify([place]))).status).toBe(400);
    expect(saveProgress).not.toHaveBeenCalled();
  });
});
