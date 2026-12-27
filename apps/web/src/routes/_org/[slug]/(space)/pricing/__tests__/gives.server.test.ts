/** What the plans open, for a visitor: from the public list, and never a guess. */
import { beforeEach, expect, it, vi } from 'vitest';

const readEveryPiece = vi.hoisted(() => vi.fn());
const logged = vi.hoisted(() => vi.fn());
vi.mock('$lib/server/kind-view', () => ({
  readEveryPiece,
  readAccess: vi.fn(),
  readTopics: vi.fn(),
}));
vi.mock('$lib/server/read-failure', () => ({ logReadFailure: logged }));

import { readGives } from '../gives.server';

type Api = Parameters<typeof readGives>[0];
const api = {} as Api;
const TIERS = [{ id: 'soul' }];
const film = {
  id: 'f',
  slug: 'f',
  title: 'F',
  contentType: 'video',
  publishedAt: '2026-12-01T00:00:00.000Z',
  creator: { id: 'c', name: null },
  isTierGated: true,
  includedInTierIds: ['soul'],
};

beforeEach(() => {
  readEveryPiece.mockReset();
  logged.mockReset();
});

it('counts what each plan opens', async () => {
  readEveryPiece.mockResolvedValue({ pieces: [film], total: 1, capped: false });
  const { soul } = await readGives(api, 'org', TIERS, Promise.resolve([]));
  expect(readEveryPiece).toHaveBeenCalledWith(api, { orgId: 'org' });
  expect(soul).toMatchObject({ counted: 'one piece', week: { id: 'f' } });
});

it('says no number when there was more than was read', async () => {
  readEveryPiece.mockResolvedValue({
    pieces: [film],
    total: 900,
    capped: true,
  });
  const { soul } = await readGives(api, 'org', TIERS, Promise.resolve([]));
  expect(soul?.counted).toBe('');
});

it('says nothing when the pieces or the portals were not read, and does not throw', async () => {
  const down = new Error('down');
  readEveryPiece.mockRejectedValueOnce(down);
  expect(await readGives(api, 'org', TIERS, Promise.resolve([]))).toEqual({});
  expect(logged).toHaveBeenCalledWith(
    expect.any(String),
    { orgId: 'org' },
    down
  );
  readEveryPiece.mockResolvedValue({ pieces: [film], total: 1, capped: false });
  expect(await readGives(api, 'org', TIERS, Promise.resolve(null))).toEqual({});
});

it('asks for nothing where there is no plan', async () => {
  expect(await readGives(api, 'org', [], Promise.resolve([]))).toEqual({});
  expect(readEveryPiece).not.toHaveBeenCalled();
});
