/**
 * What each plan opens is read for a visitor alone, and only where the org's
 * look draws this page: it is up to six more pages of the public list. The
 * portals are read once for both, and a read of them that failed is told to it
 * and to the drawn page as a failure, where today's rail has an empty list.
 */
import { LOOK_KEY } from '@codex/validation/pure';
import { beforeEach, expect, it, vi } from 'vitest';

const portals = vi.hoisted(() => vi.fn());
const readGives = vi.hoisted(() => vi.fn());
const logged = vi.hoisted(() => vi.fn());
vi.mock('$lib/server/api', () => ({
  createServerApi: () => ({
    tiers: { list: async () => [{ id: 'soul' }] },
    subscription: { getCurrent: async () => null },
    content: { getPublicContent: async () => ({ items: [] }) },
    org: { getPublicStats: async () => null },
    access: { listPublishedJourneys: portals },
  }),
}));
vi.mock('$lib/server/read-failure', () => ({ logReadFailure: logged }));
vi.mock('../gives.server', () => ({ readGives }));

import { load } from '../+page.server';

const SPACE = { id: 'org-1', slug: 'demo' };
const MARROW = {
  id: 'org-1',
  slug: 'of-blood-and-bones',
  brandFineTune: { tokenOverrides: JSON.stringify({ [LOOK_KEY]: 'drawn' }) },
};
const GIVES = { soul: { counted: 'six pieces' } };

async function read(org: object, inside: boolean) {
  const result = await load({
    parent: async () => ({ org, inside }),
    locals: { user: null },
    platform: { env: {} },
    cookies: {},
    setHeaders: () => {},
    depends: () => {},
    url: new URL('http://demo.lvh.me:3000/pricing'),
  } as unknown as Parameters<typeof load>[0]);
  if (!result) throw new Error('load returned void');
  return result;
}

beforeEach(() => {
  portals.mockReset().mockResolvedValue([{ pageId: 'p' }]);
  readGives.mockReset().mockResolvedValue(GIVES);
  logged.mockReset();
});

it('is read for a visitor where the look draws the page', async () => {
  const { gives } = await read(MARROW, false);
  expect(await gives).toEqual(GIVES);
  const [, orgId, tiers, all] = readGives.mock.calls[0] ?? [];
  expect([orgId, tiers, await all]).toEqual([
    'org-1',
    [{ id: 'soul' }],
    [{ pageId: 'p' }],
  ]);
  expect(portals).toHaveBeenCalledTimes(1);
});

it.each([
  ['somebody inside', MARROW, true],
  ['a visitor of every other space', SPACE, false],
])('is not read for %s', async (_who, org, inside) => {
  expect((await read(org, inside)).gives).toBeNull();
  expect(readGives).not.toHaveBeenCalled();
});

it('is told that the portals were not read; the page has none', async () => {
  portals.mockRejectedValue(new Error('down'));
  const page = await read(MARROW, false);
  expect(await page.portals).toEqual([]);
  expect(await readGives.mock.calls[0]?.[3]).toBeNull();
});

it.each([
  ['where the look draws the page', MARROW, true],
  ['in every other space, whose page is told nothing new', SPACE, null],
])('logs portals that were not read %s', async (_where, org, failed) => {
  const down = new Error('down');
  portals.mockRejectedValue(down);
  const page = await read(org, false);
  expect(await page.portals).toEqual([]);
  expect(await page.portalsFailed).toBe(failed);
  expect(logged.mock.calls).toEqual([
    ['Pricing portals not loaded', { orgId: 'org-1' }, down],
  ]);
});

it.each([
  ['none', []],
  ['some', [{ pageId: 'p' }]],
])('does not say so of a space that has %s', async (_which, all) => {
  portals.mockResolvedValue(all);
  const page = await read(MARROW, true);
  expect(await page.portals).toEqual(all);
  expect(await page.portalsFailed).toBe(false);
  expect(logged).not.toHaveBeenCalled();
});
