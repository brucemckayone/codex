import type { KVNamespace } from '@cloudflare/workers-types';
import { VersionedCache } from '@codex/cache';
import type { SharedCourseOffer } from '@codex/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { type CourseOfferCacheArgs, courseOfferCache } from '../cache-fanout';

/**
 * A course's shared offer, cached by its course id (Codex-4mxee.10.18 step
 * 8): read once, read again after any write to one of its inputs bumps it,
 * and nothing cached when its read fails.
 */

/** A KV that keeps what it is given, as the real one does for these calls. */
function memoryKV(): KVNamespace {
  const store = new Map<string, string>();
  return {
    get: vi.fn(async (key: string, type?: string) => {
      const value = store.get(key);
      if (value === undefined) return null;
      return type === 'json' ? JSON.parse(value) : value;
    }),
    put: vi.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    delete: vi.fn(async (key: string) => {
      store.delete(key);
    }),
    list: vi.fn(),
    getWithMetadata: vi.fn(),
  } as unknown as KVNamespace;
}

const OFFER: SharedCourseOffer = {
  courseId: 'course-1',
  organizationId: 'org-1',
  paths: ['purchase'],
  purchase: { priceCents: 4000 },
  subscription: null,
  tiers: [],
};

function setUp(courseRows: { id: string }[] | Error = []) {
  const pending: Promise<unknown>[] = [];
  const waitUntil = (promise: Promise<unknown>) => {
    pending.push(promise);
  };
  const cache = new VersionedCache({ kv: memoryKV(), waitUntil });
  const where = vi.fn(async () => {
    if (courseRows instanceof Error) throw courseRows;
    return courseRows;
  });
  const db = {
    select: () => ({ from: () => ({ where }) }),
  } as unknown as ReturnType<CourseOfferCacheArgs['db']>;
  const logger = { warn: vi.fn() };
  const offers = courseOfferCache({
    cache,
    waitUntil,
    db: () => db,
    logger: logger as unknown as CourseOfferCacheArgs['logger'],
  });
  const settled = () => Promise.all(pending.splice(0));
  return { offers, settled, where, logger };
}

describe('courseOfferCache', () => {
  it('reads a course once, then from the cache', async () => {
    const { offers, settled } = setUp();
    const fetch = vi.fn(async () => OFFER);
    expect(await offers.read('course-1', fetch)).toEqual(OFFER);
    await settled();
    expect(await offers.read('course-1', fetch)).toEqual(OFFER);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('reads it again after a write bumps it, and only that course', async () => {
    const { offers, settled } = setUp();
    const one = vi.fn(async () => OFFER);
    const two = vi.fn(async () => ({ ...OFFER, courseId: 'course-2' }));
    await offers.read('course-1', one);
    await offers.read('course-2', two);
    await settled();

    offers.changed(['course-1']);
    await settled();
    const repriced = { ...OFFER, purchase: { priceCents: 5000 } };
    expect(await offers.read('course-1', async () => repriced)).toEqual(
      repriced
    );
    await offers.read('course-2', two);
    expect(two).toHaveBeenCalledOnce();
  });

  it('caches nothing when the read fails', async () => {
    const { offers, settled } = setUp();
    const failing = vi.fn(async (): Promise<SharedCourseOffer> => {
      throw new Error('database down');
    });
    await expect(offers.read('course-1', failing)).rejects.toThrow(
      'database down'
    );
    await settled();
    const fetch = vi.fn(async () => OFFER);
    expect(await offers.read('course-1', fetch)).toEqual(OFFER);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('bumps every live course of the org for a tier write', async () => {
    const { offers, settled, where } = setUp([
      { id: 'course-1' },
      { id: 'course-2' },
    ]);
    const one = vi.fn(async () => OFFER);
    const two = vi.fn(async () => ({ ...OFFER, courseId: 'course-2' }));
    await offers.read('course-1', one);
    await offers.read('course-2', two);
    await settled();

    await offers.changedInOrg('org-1');
    await settled();
    expect(where).toHaveBeenCalledOnce();
    await offers.read('course-1', one);
    await offers.read('course-2', two);
    expect(one).toHaveBeenCalledTimes(2);
    expect(two).toHaveBeenCalledTimes(2);
  });

  it('logs a failed read of the org’s courses, and never throws', async () => {
    const { offers, logger } = setUp(new Error('database down'));
    await expect(offers.changedInOrg('org-1')).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalledWith(
      'cache: org course offers invalidate failed',
      expect.objectContaining({ organizationId: 'org-1' })
    );
  });
});
