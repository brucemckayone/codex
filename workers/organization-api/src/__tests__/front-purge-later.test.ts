/**
 * FrontPurgeLater (Codex-4mxee.13): the second purge of an org's kept Front,
 * a minute after the write (the owner, 2026-12-17). The object's logic runs
 * on a fake state, its alarm's purge on a recorded seam; one case reaches the
 * real binding in this worker's test env, so a config without it fails here.
 */
import { env, runInDurableObject } from 'cloudflare:test';
import { FRONT_COPY_PATH } from '@codex/constants';
import type { Bindings } from '@codex/shared-types';
import {
  FRONT_PURGE_AGAIN_MS,
  FRONT_PURGE_LATER_MAX_URLS,
  FRONT_PURGE_LATER_PATH,
  type HeldFrontPurge,
} from '@codex/worker-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FrontPurgeLater } from '../front-purge-later';

/** The test env, typed with the pool's own namespace (as media-api's tests do). */
type TestEnv = typeof env & { FRONT_PURGE_LATER?: DurableObjectNamespace };

const ORG_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const COPY = `https://acme.revelations.studio${FRONT_COPY_PATH}`;
const OLD = `https://old-acme.revelations.studio${FRONT_COPY_PATH}`;
const AT = `https://front-purge-later.internal${FRONT_PURGE_LATER_PATH}`;

/** A Durable Object state with storage in a map and its one alarm. */
function fakeState() {
  const store = new Map<string, unknown>();
  let alarm: number | null = null;
  const storage = {
    get: async (key: string) => store.get(key),
    put: async (key: string, value: unknown) => {
      store.set(key, structuredClone(value));
    },
    delete: async (key: string) => store.delete(key),
    setAlarm: async (at: number) => {
      alarm = at;
    },
    getAlarm: async () => alarm,
  };
  return {
    state: { storage } as unknown as DurableObjectState,
    held: () => store.get('held') as HeldFrontPurge | undefined,
    alarm: () => alarm,
  };
}

function objectWith() {
  const fake = fakeState();
  const purge = vi.fn(async () => ({ purged: true, tries: 1 }));
  const object = new FrontPurgeLater(
    fake.state,
    { ENVIRONMENT: 'production' } as unknown as Bindings,
    purge
  );
  return { object, purge, ...fake };
}

const schedule = (object: FrontPurgeLater, body: unknown, path = AT) =>
  object.fetch(
    new Request(path, { method: 'POST', body: JSON.stringify(body) })
  );

afterEach(() => {
  vi.useRealTimers();
});

describe('FrontPurgeLater: holding a schedule', () => {
  it('holds the addresses and sets its alarm a minute and more after the write', async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const { object, held, alarm } = objectWith();

    const response = await schedule(object, { orgId: ORG_ID, urls: [COPY] });

    expect(response.status).toBe(204);
    expect(held()).toEqual({ orgId: ORG_ID, urls: [COPY] });
    expect(alarm()).toBe(1_000_000 + FRONT_PURGE_AGAIN_MS);
  });

  it('makes a burst ONE second purge: the addresses joined, the alarm after the latest write', async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const { object, held, alarm } = objectWith();

    await schedule(object, { orgId: ORG_ID, urls: [COPY] });
    vi.setSystemTime(1_030_000);
    await schedule(object, { orgId: ORG_ID, urls: [COPY, OLD] });

    expect(held()).toEqual({ orgId: ORG_ID, urls: [COPY, OLD] });
    expect(alarm()).toBe(1_030_000 + FRONT_PURGE_AGAIN_MS);
  });

  it('keeps at most the purger cap, the newest', async () => {
    const { object, held } = objectWith();
    const urls = Array.from(
      { length: FRONT_PURGE_LATER_MAX_URLS },
      (_, i) => `${COPY}?${i}`
    );

    await schedule(object, { orgId: ORG_ID, urls });
    await schedule(object, { orgId: ORG_ID, urls: [OLD] });

    expect(held()?.urls).toHaveLength(FRONT_PURGE_LATER_MAX_URLS);
    expect(held()?.urls.at(-1)).toBe(OLD);
    expect(held()?.urls).not.toContain(`${COPY}?0`);
  });

  it('refuses a body that is not a schedule, and holds nothing', async () => {
    const { object, held, alarm } = objectWith();

    for (const body of [null, { orgId: ORG_ID }, { orgId: ORG_ID, urls: [] }]) {
      expect((await schedule(object, body)).status).toBe(400);
    }
    expect(held()).toBeUndefined();
    expect(alarm()).toBeNull();
  });

  it('answers 404 off its one route', async () => {
    const { object, alarm } = objectWith();

    const response = await schedule(
      object,
      { orgId: ORG_ID, urls: [COPY] },
      'https://front-purge-later.internal/elsewhere'
    );

    expect(response.status).toBe(404);
    expect(alarm()).toBeNull();
  });
});

describe('FrontPurgeLater: the alarm', () => {
  it('purges what it holds, once, and forgets it', async () => {
    const { object, purge, held } = objectWith();
    await schedule(object, { orgId: ORG_ID, urls: [COPY, OLD] });

    await object.alarm();

    expect(purge).toHaveBeenCalledTimes(1);
    expect(purge).toHaveBeenCalledWith(expect.anything(), {
      orgId: ORG_ID,
      urls: [COPY, OLD],
    });
    expect(held()).toBeUndefined();
  });

  it('purges nothing when it holds nothing', async () => {
    const { object, purge } = objectWith();

    await object.alarm();

    expect(purge).not.toHaveBeenCalled();
  });

  it('keeps a schedule that lands while it purges, for the next alarm', async () => {
    const { object, purge, held } = objectWith();
    await schedule(object, { orgId: ORG_ID, urls: [COPY] });
    purge.mockImplementationOnce(async () => {
      await schedule(object, { orgId: ORG_ID, urls: [OLD] });
      return { purged: true, tries: 1 };
    });

    await object.alarm();

    expect(held()).toEqual({ orgId: ORG_ID, urls: [OLD] });
  });
});

describe('FrontPurgeLater: bound in this worker', () => {
  it('the test env binds it, and a schedule sets its alarm', async () => {
    const namespace = (env as TestEnv).FRONT_PURGE_LATER;
    expect(namespace).toBeDefined();
    if (!namespace) return;
    const stub = namespace.get(namespace.idFromName(ORG_ID));
    const before = Date.now();

    const response = await stub.fetch(AT, {
      method: 'POST',
      body: JSON.stringify({ orgId: ORG_ID, urls: [COPY] }),
    });

    expect(response.status).toBe(204);
    const alarm = await runInDurableObject(stub, async (_object, state) => {
      const at = await state.storage.getAlarm();
      await state.storage.deleteAlarm();
      return at;
    });
    expect(alarm).toBeGreaterThanOrEqual(before + FRONT_PURGE_AGAIN_MS);
  });
});
