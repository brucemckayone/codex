/** Which request the maker makes for each thing it asks, and what it sends. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { blankPortal } from '../blank';

const remote = vi.hoisted(() => {
  const asked: [string, unknown][] = [];
  const request = (name: string) => (given: unknown) => {
    asked.push([name, given]);
    return Promise.resolve({ ok: true, by: name });
  };
  return { asked, request };
});
vi.mock('$lib/remote/portal-maker.remote', () => {
  const { request } = remote;
  return {
    changePortalAddress: request('address'),
    deletePortal: request('delete'),
    discardPortalDraft: request('discard'),
    findPortalPieces: request('pieces'),
    keepPortalDrawings: request('drawings'),
    keepPortalPicture: request('picture'),
    openPortal: request('open'),
    publishPortal: request('publish'),
    readPortalPeople: request('people'),
    savePortalDraft: request('save'),
    setPortalOnFront: request('front'),
    setPortalSale: request('sale'),
  };
});
/** A query is asked afresh: an old answer would bring an old draft back. */
const fresh = vi.hoisted(() => vi.fn((query: unknown) => query));
vi.mock('$lib/remote/query-result', async (original) => ({
  ...(await original<typeof import('$lib/remote/query-result')>()),
  readFreshQuery: fresh,
}));
vi.mock('../piece-server', () => ({
  createPieceServer: (space: string) => ({
    publishPiece: () => space,
    uploadPiece: () => space,
  }),
}));

import { createMakerServer } from '../maker-server';

const server = () => createMakerServer('p1', 'space');
beforeEach(() => {
  remote.asked.length = 0;
  fresh.mockClear();
});

describe('the maker’s server', () => {
  it('saves this portal, against the revision it was made from', async () => {
    const doc = blankPortal('Salt');
    await server().save({ rev: 3, doc, changes: 2 });
    expect(remote.asked).toEqual([
      ['save', { id: 'p1', rev: 3, doc, changes: 2 }],
    ]);
  });

  it('does what is done to all of it, each by its own request', async () => {
    const { whole } = server();
    await whole.publish(4, 'live 1');
    await whole.discard(5);
    await whole.sell(false);
    await whole.show(true);
    await whole.remove();
    expect(remote.asked).toEqual([
      ['publish', { id: 'p1', rev: 4, liveRev: 'live 1' }],
      ['discard', { id: 'p1', rev: 5 }],
      ['sale', { id: 'p1', on: false }],
      ['front', { id: 'p1', on: true }],
      ['delete', { id: 'p1' }],
    ]);
  });

  it('asks afresh for the portal, its people and the pieces', async () => {
    const of = { q: 'sea', kind: null, unused: true, page: 2 };
    await server().read();
    await server().readPeople('7d');
    await server().findPieces(of);
    expect(remote.asked).toEqual([
      ['open', 'p1'],
      ['people', { id: 'p1', period: '7d' }],
      ['pieces', of],
    ]);
    expect(fresh).toHaveBeenCalledTimes(3);
  });

  it('sends a picture as text, with the stage it is for', async () => {
    const file = new File(['sea'], 'sea.png', { type: 'image/png' });
    await server().keepPicture(file, 'stage', 's1');
    await server().keepPicture(file, 'cover');
    const sent = `data:image/png;base64,${btoa('sea')}`;
    expect(remote.asked).toEqual([
      ['picture', { id: 'p1', for: 'stage', stageId: 's1', file: sent }],
      ['picture', { id: 'p1', for: 'cover', stageId: undefined, file: sent }],
    ]);
  });

  it('keeps two drawings by the cover they were made from', async () => {
    const pair = { key: 'k', inks: 'i', paper: 'data:a', dark: 'data:b' };
    await server().keepDrawings(pair);
    await server().changeAddress('salt');
    expect(remote.asked).toEqual([
      ['drawings', { id: 'p1', ...pair }],
      ['address', { id: 'p1', slug: 'salt' }],
    ]);
  });
});
