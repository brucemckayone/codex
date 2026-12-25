/** What a visitor's Explore is made from: all there is, once, and each read by itself. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { failure } = vi.hoisted(() => ({ failure: vi.fn() }));
vi.mock('$lib/server/read-failure', () => ({ logReadFailure: failure }));
vi.mock('$lib/server/for-you', () => ({
  readCardAccess: async () => ({
    team: false,
    tierId: null,
    following: false,
    bought: ['p0'],
  }),
}));

import { firstLine, readForVisitor } from '../visitor.server';

const row = (i: number, over: object = {}) => ({
  id: `p${i}`,
  slug: `piece-${i}`,
  title: `Piece ${i}`,
  description: `The first line of ${i}. Then more.`,
  contentType: 'video',
  contentBody: 'x'.repeat(4000),
  categorySlugs: ['healing'],
  organization: { slug: 'of-blood-and-bones' },
  creator: { id: 'u1', name: 'Luzura Peralta' },
  isFree: true,
  publishedAt: '2026-12-01T00:00:00.000Z',
  ...over,
});
const getPublicContent = vi.fn();
const listPublishedJourneys = vi.fn();
const getPublicCreators = vi.fn();
const api = {
  content: {
    getPublicContent,
    getPublicCategories: async () => [
      { id: 't', slug: 'healing', name: 'Healing' },
    ],
  },
  access: { listPublishedJourneys },
  org: { getPublicCreators },
};
const read = (user: { id: string } | null = null) =>
  readForVisitor({
    api,
    org: { id: 'o1', slug: 'of-blood-and-bones' },
    user,
  } as unknown as Parameters<typeof readForVisitor>[0]);

/** A list of this many, a page at a time. */
const holds = (total: number) =>
  getPublicContent.mockImplementation(async (params: URLSearchParams) => {
    const page = Number(params.get('page'));
    const from = (page - 1) * 50;
    return {
      items: Array.from({ length: Math.min(50, total - from) }, (_, i) =>
        row(from + i, i % 5 === 0 ? { contentType: 'audio' } : {})
      ),
      pagination: { total },
    };
  });

describe('Explore, read for a visitor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    holds(12);
    listPublishedJourneys.mockResolvedValue([{ pageId: 'j1' }]);
    getPublicCreators.mockResolvedValue({
      items: [
        {
          id: 'u1',
          name: 'Luzura Peralta',
          username: 'luzura',
          avatarUrl: null,
          bio: 'long',
        },
      ],
    });
  });

  it('asks for the list once while a page holds it all', async () => {
    const { shelves } = await read();
    expect(getPublicContent).toHaveBeenCalledTimes(1);
    const { video, audio, written } = shelves.kinds;
    expect(video.ok && video.pieces).toHaveLength(9);
    expect(audio.ok && audio.pieces).toHaveLength(3);
    expect(written).toEqual({ ok: true, pieces: [], total: 0, capped: false });
  });

  it('reads a longer one to its end, and stops at the newest 300', async () => {
    holds(120);
    await read();
    expect(getPublicContent).toHaveBeenCalledTimes(3);
    getPublicContent.mockClear();
    holds(900);
    const { shelves } = await read();
    expect(getPublicContent).toHaveBeenCalledTimes(6);
    expect(shelves.kinds.video).toMatchObject({ ok: true, capped: true });
  });

  it('sends what a card needs and no more', async () => {
    const { shelves, about } = await read();
    const sent = JSON.stringify(shelves.kinds);
    expect(sent).not.toContain('xxxx');
    expect(sent).not.toContain('organizationSlug');
    expect(about.p1).toBe('The first line of 1.');
    expect(shelves.people[0]).toEqual({
      id: 'u1',
      name: 'Luzura Peralta',
      username: 'luzura',
      avatarUrl: null,
    });
  });

  it('sends what a maker says, of those who made something here, and only links that leave for the web', async () => {
    const person = {
      id: 'u1',
      name: 'Luzura Peralta',
      username: 'luzura',
      avatarUrl: null,
      bio: 'Sits with people.',
      socialLinks: {
        twitter: '@luzura',
        website: 'https://luzura.example',
        youtube: 'javascript:alert(1)',
      },
    };
    getPublicCreators.mockResolvedValue({
      items: [person, { ...person, id: 'u2' }],
    });
    expect((await read()).makers).toEqual({
      u1: {
        bio: 'Sits with people.',
        links: [{ to: 'website', href: 'https://luzura.example' }],
      },
    });
    getPublicCreators.mockResolvedValue({
      items: [{ ...person, bio: null, socialLinks: null }],
    });
    expect((await read()).makers).toEqual({});
  });

  it('knows a stranger has nothing, and what somebody signed in has bought', async () => {
    expect((await read()).shelves.access).toMatchObject({
      ok: true,
      value: { bought: [], following: false },
    });
    expect((await read({ id: 'me' })).shelves.access).toMatchObject({
      ok: true,
      value: { bought: ['p0'] },
    });
  });

  it('keeps the page when a read fails, and never calls it empty', async () => {
    const gone = new Error('gone');
    getPublicContent.mockRejectedValue(gone);
    listPublishedJourneys.mockRejectedValue(gone);
    getPublicCreators.mockRejectedValue(gone);
    const { shelves, portals } = await read();
    expect(Object.values(shelves.kinds)).toEqual([
      { ok: false },
      { ok: false },
      { ok: false },
    ]);
    expect(portals).toEqual({ ok: false });
    expect(shelves.topics.ok).toBe(true);
    expect(failure).toHaveBeenCalledTimes(3);
  });
});

describe('a line about a piece', () => {
  it('is its first sentence, or the words a line holds', () => {
    expect(firstLine('One.  Two.')).toBe('One.');
    expect(firstLine(null)).toBe('');
    const long = firstLine('word '.repeat(60));
    expect(long.length).toBeLessThanOrEqual(141);
    expect(long.endsWith('word…')).toBe(true);
  });
});
