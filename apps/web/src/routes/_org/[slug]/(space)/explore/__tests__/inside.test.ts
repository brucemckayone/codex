/** Explore's own reads for somebody inside: each by itself, and none about them. */
import { expect, it, vi } from 'vitest';
import { readForInside } from '../inside.server';

type Asks = Parameters<typeof readForInside>[0];

it('hands each on by itself, and one that fails or hangs says nothing of the others', async () => {
  const api = {
    content: {
      getPublicContent: vi.fn(async (params: URLSearchParams) => {
        if (params.get('contentType') === 'audio') throw new Error('gone');
        if (params.get('contentType') === 'written')
          await new Promise(() => {});
        return { items: [], pagination: { total: 0 } };
      }),
      getPublicCategories: async () => [],
    },
    access: { listPublishedJourneys: async () => [{ slug: 'the-door' }] },
  };
  const reads = readForInside({
    api: api as unknown as Asks['api'],
    org: { id: 'org-1' } as Asks['org'],
  });
  expect(await reads.video).toMatchObject({ ok: true, pieces: [] });
  expect(await reads.audio).toEqual({ ok: false });
  expect(await reads.topics).toEqual({ ok: true, value: [] });
  expect(await reads.portals).toMatchObject({ value: [{ slug: 'the-door' }] });
  // Who they are is the frame's to ask: this api has no such question to give.
  expect(reads.standing).toBeUndefined();
});
