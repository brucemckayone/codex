/** Which of the app's requests are made, and in which order. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => [] as unknown[][]);
const piece = vi.hoisted(() => ({ now: {} as Record<string, unknown> }));
const refuses = vi.hoisted(() => ({ error: null as unknown }));
vi.mock('$lib/remote/content.remote', () => {
  const did = (name: string) => async (args: unknown) => {
    calls.push([name, args]);
    if (name === 'publish' && refuses.error) throw refuses.error;
    return {};
  };
  return {
    getContent: (id: string) => ({ id }),
    saveContent: did('save'),
    publishContent: did('publish'),
    publishContentWhenReady: did('publish when ready'),
    readPublishState: did('read'),
    createContentDraft: did('draft'),
    deleteContent: did('delete'),
  };
});
vi.mock('$lib/remote/media.remote', () => ({ getMediaItem: vi.fn() }));
vi.mock('$lib/client/media-status.svelte', () => ({
  mediaStatus: { register: vi.fn() },
}));
vi.mock('$lib/client/upload-queue.svelte', () => ({
  uploadQueue: { items: [], add: () => [] },
}));
vi.mock('$lib/remote/query-result', async (original) => ({
  ...(await original<typeof import('$lib/remote/query-result')>()),
  readFreshQuery: async () => piece.now,
}));

import { createPieceServer } from '../piece-server';

const open = {
  courseOnly: false,
  isPurchasable: false,
  isTierGated: false,
  isFollowerGated: false,
  isTeamOnly: false,
};
beforeEach(() => {
  calls.length = 0;
  refuses.error = null;
  piece.now = open;
});

describe('publishing a practice', () => {
  const { publishPiece } = createPieceServer('o1');

  it('closes one that everybody could open, before it is published', async () => {
    expect(await publishPiece('c1')).toEqual({ ok: true });
    expect(calls).toEqual([
      ['save', { id: 'c1', patch: { courseOnly: true } }],
      ['publish', 'c1'],
    ]);
  });

  it.each([
    'courseOnly',
    'isPurchasable',
    'isTierGated',
    'isFollowerGated',
    'isTeamOnly',
  ])('leaves one with %s as its creator set it', async (gate) => {
    piece.now = { ...open, [gate]: true };
    await publishPiece('c1');
    expect(calls).toEqual([['publish', 'c1']]);
  });

  it('gives a refusal in the server’s words, and an outage in none', async () => {
    refuses.error = { status: 422, body: { message: 'Set up payouts first.' } };
    expect(await publishPiece('c1')).toEqual({
      ok: false,
      message: 'Set up payouts first.',
    });
    refuses.error = { status: 503, body: { message: 'upstream reset' } };
    expect(await publishPiece('c1')).toEqual({ ok: false, message: undefined });
    refuses.error = new TypeError('Failed to fetch');
    expect(await publishPiece('c1')).toEqual({ ok: false, message: undefined });
  });
});
