import { describe, expect, it, vi } from 'vitest';
import { loadPieceMaker } from './piece';

vi.mock('$lib/server/read-failure', () => ({ logReadFailure: vi.fn() }));

/**
 * The piece page's maker (Codex-4mxee.9.2): found by id in the org's public
 * makers; never rejects, so a failed read draws the name the row has.
 */
const maker = (id: string) => ({
  id,
  name: `Maker ${id}`,
  username: `m${id}`,
  avatarUrl: `avatars/${id}.webp`,
  bio: `About ${id}.`,
  contentCount: 7,
});

const apiWith = (
  getPublicCreators: (
    slug: string,
    params?: URLSearchParams
  ) => Promise<unknown>
) => ({ org: { getPublicCreators } }) as never;

describe('loadPieceMaker', () => {
  it('finds the maker by id among the org’s public makers', async () => {
    const get = vi.fn(async () => ({
      items: [maker('a'), maker('b')],
      pagination: {},
    }));
    await expect(loadPieceMaker(apiWith(get), 'org', 'b')).resolves.toEqual({
      name: 'Maker b',
      username: 'mb',
      avatarUrl: 'avatars/b.webp',
      bio: 'About b.',
      contentCount: 7,
    });
    expect(get).toHaveBeenCalledWith('org', expect.any(URLSearchParams));
  });

  it('is null for a maker the list does not hold, or no maker', async () => {
    const get = vi.fn(async () => ({ items: [maker('a')], pagination: {} }));
    await expect(loadPieceMaker(apiWith(get), 'org', 'z')).resolves.toBeNull();
    await expect(loadPieceMaker(apiWith(get), 'org', null)).resolves.toBeNull();
  });

  it('never rejects: a failed read is null', async () => {
    const get = vi.fn(async () => {
      throw new Error('down');
    });
    await expect(loadPieceMaker(apiWith(get), 'org', 'a')).resolves.toBeNull();
  });
});
