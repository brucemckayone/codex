/**
 * The services a webhook or a route is given bump the course offers their
 * writes change (Codex-4mxee.10.18 step 8). Built as the Stripe product
 * webhook builds them (`createWebhookServices`, the same registry every
 * route's `procedure()` uses), so no path can be handed a tier or plan
 * service that bumps nothing.
 *
 * DATABASE-FREE: each write's own work is stubbed on the class it extends
 * (`course-offer-bumps.ts`), and the read of the org's courses is the stub
 * client below; what is real is the registry, the offer cache and the KV
 * version keys it writes.
 */
import type { KVNamespace } from '@cloudflare/workers-types';
import { buildVersionKey } from '@codex/cache';
import type { Bindings } from '@codex/shared-types';
import { CourseSubscriptionService, TierService } from '@codex/subscription';
import type Stripe from 'stripe';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWebhookServices } from '../webhook-services';

const orgCourses = vi.hoisted(() => [{ id: 'course-1' }, { id: 'course-2' }]);
vi.mock('@codex/database', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codex/database')>()),
  createHyperdriveDbClient: vi.fn(async () => ({
    db: {},
    cleanup: async () => {},
  })),
  // The stateless client the offer cache names an org's courses through.
  createDbClient: vi.fn(() => ({
    select: () => ({ from: () => ({ where: async () => orgCourses }) }),
  })),
}));

/** A KV that keeps what it is given. */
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

async function webhookServices() {
  const kv = memoryKV();
  const waitUntil = vi.fn();
  const ctx = {
    waitUntil,
    passThroughOnException: vi.fn(),
  } as unknown as ExecutionContext;
  const env = {
    DB_METHOD: 'NEON_BRANCH',
    DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/never-connected',
    ENVIRONMENT: 'production',
    WEB_APP_URL: 'https://app.example.test',
    CACHE_KV: kv,
  } as unknown as Bindings;
  const { services } = await createWebhookServices(env, ctx, {
    stripe: {} as Stripe,
  });
  /** Every bump the services handed the runtime, settled. */
  const settled = () =>
    Promise.all(waitUntil.mock.calls.map(([promise]) => promise));
  const bumped = async (courseId: string) =>
    (await kv.get(buildVersionKey(courseId), 'text')) !== null;
  return { services, settled, bumped };
}

/** The class a bumping service extends: its writes' own work, stubbed here. */
const writesOf = <T extends object>(bumping: { prototype: T }): T =>
  Object.getPrototypeOf(bumping.prototype) as T;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the services a webhook is given bump the course offers', () => {
  it('a Dashboard rename through the product webhook’s tier service bumps every course of the org', async () => {
    const { services, settled, bumped } = await webhookServices();
    vi.spyOn(
      writesOf(TierService),
      'applyStripeProductUpdate'
    ).mockResolvedValue({
      tierId: 'tier-1',
      organizationId: 'org-1',
      changed: true,
    });

    await services.tier.applyStripeProductUpdate({
      id: 'prod_1',
    } as Stripe.Product);
    await settled();

    expect(await bumped('course-1')).toBe(true);
    expect(await bumped('course-2')).toBe(true);
  });

  it('a replayed rename that changed nothing bumps nothing', async () => {
    const { services, settled, bumped } = await webhookServices();
    vi.spyOn(
      writesOf(TierService),
      'applyStripeProductUpdate'
    ).mockResolvedValue({
      tierId: 'tier-1',
      organizationId: 'org-1',
      changed: false,
    });

    await services.tier.applyStripeProductUpdate({
      id: 'prod_1',
    } as Stripe.Product);
    await settled();

    expect(await bumped('course-1')).toBe(false);
  });

  it('a plan withdrawn through the plan service bumps its course, and one that throws still does', async () => {
    const { services, settled, bumped } = await webhookServices();
    const write = vi
      .spyOn(writesOf(CourseSubscriptionService), 'deactivatePlan')
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('rolled back'));

    await services.courseSubscription.deactivatePlan('org-1', 'course-7');
    await expect(
      services.courseSubscription.deactivatePlan('org-1', 'course-8')
    ).rejects.toThrow('rolled back');
    await settled();

    expect(write).toHaveBeenCalledTimes(2);
    expect(await bumped('course-7')).toBe(true);
    expect(await bumped('course-8')).toBe(true);
  });
});
