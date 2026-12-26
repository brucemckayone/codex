/**
 * Plans that could not be read are not a space with none: the load says which.
 */
import { beforeEach, expect, it, vi } from 'vitest';

const listTiers = vi.fn();
const logged = vi.hoisted(() => vi.fn());
vi.mock('$lib/server/api', () => ({
  createServerApi: () => ({
    tiers: { list: listTiers },
    subscription: { getCurrent: vi.fn() },
    content: { getPublicContent: async () => ({ items: [] }) },
    org: { getPublicStats: async () => null },
    access: { listPublishedJourneys: async () => [] },
  }),
}));
vi.mock('$lib/server/read-failure', () => ({ logReadFailure: logged }));

import { load } from '../+page.server';

const read = async () => {
  const result = await load({
    parent: async () => ({ org: { id: 'org-1', slug: 'demo' } }),
    locals: { user: null },
    platform: { env: {} },
    cookies: {},
    setHeaders: () => {},
    depends: () => {},
    url: new URL('http://demo.lvh.me:3000/pricing'),
  } as unknown as Parameters<typeof load>[0]);
  if (!result) throw new Error('load returned void');
  return result;
};

beforeEach(() => {
  listTiers.mockReset();
  logged.mockReset();
});

it('says so when they could not be read, and logs why', async () => {
  const down = new Error('org worker unreachable');
  listTiers.mockRejectedValue(down);
  const { tiers, tiersFailed } = await read();
  expect(tiersFailed).toBe(true);
  expect(tiers).toEqual([]);
  expect(logged).toHaveBeenCalledWith(
    expect.any(String),
    { orgId: 'org-1' },
    down
  );
});

it('does not say so of a space that has none, or some', async () => {
  listTiers.mockResolvedValueOnce([]);
  expect((await read()).tiersFailed).toBe(false);
  listTiers.mockResolvedValueOnce([{ id: 't' }]);
  expect(await read()).toMatchObject({
    tiersFailed: false,
    tiers: [{ id: 't' }],
  });
  expect(logged).not.toHaveBeenCalled();
});
