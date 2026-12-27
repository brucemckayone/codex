/**
 * Who may set a portal's monthly and yearly price: the worker with the Stripe
 * key, where publishing is done, and no other. Every worker says that it can be
 * set, for the maker is opened from one that never has the key.
 *
 * DATABASE-FREE: the client is constructed, never asked.
 */
import type { Bindings } from '@codex/shared-types';
import { PortalPlanPrices } from '@codex/subscription';
import { describe, expect, it, vi } from 'vitest';
import { createServiceRegistry } from '../service-registry';

vi.mock('@codex/database', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codex/database')>()),
  createHyperdriveDbClient: vi.fn(async () => ({
    db: {},
    cleanup: async () => {},
  })),
}));

const makerWith = async (env: Record<string, string>) => {
  const { registry, cleanup } = await createServiceRegistry({
    DB_METHOD: 'NEON_BRANCH',
    DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/never-connected',
    ENVIRONMENT: 'test',
    ...env,
  } as unknown as Bindings);
  const maker = registry.portalMaker as unknown as {
    plans: unknown;
    plansReady: boolean;
  };
  await cleanup();
  return maker;
};

describe('a portal’s monthly and yearly price', () => {
  it('is set where the key is', async () => {
    const maker = await makerWith({ STRIPE_SECRET_KEY: 'sk_test_none' });
    expect(maker.plans).toBeInstanceOf(PortalPlanPrices);
    expect(maker.plansReady).toBe(true);
  });

  it('is refused where it isn’t, and still said to be possible', async () => {
    const maker = await makerWith({});
    expect(maker.plans).toBeNull();
    expect(maker.plansReady).toBe(true);
  });
});
