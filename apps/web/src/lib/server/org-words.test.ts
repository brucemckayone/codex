/**
 * The lines and names that New and Search draw, read on the server: from the
 * same questions the catalogue asks, whole or not at all, and not at all when
 * the ones held still stand.
 */
import { CacheType } from '@codex/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LINE_LETTERS } from '$lib/org-copy/words';
import { readCatalogue } from './org-sets';
import { readOrgWords } from './org-words';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const ORG = { id: '11111111-1111-4111-8111-111111111111', slug: 'org' };
const DESCRIBED: Record<string, string | null> = {
  video: 'Lie down first. Then listen to the river.',
  audio: null,
  written: `${'Water '.repeat(60)}ends.`,
};

function fakeApi() {
  return {
    content: {
      getPublicContent: vi.fn(async (params: URLSearchParams) => {
        const type = params.get('contentType') ?? '';
        const item = {
          id: type,
          slug: type,
          title: type,
          contentType: type,
          description: DESCRIBED[type],
          creator: { id: 'c1', name: 'Ada' },
        };
        return { items: [item], pagination: { total: 1 } };
      }),
      getPublicCategories: vi.fn(async () => []),
    },
    access: {
      listPortalPracticeNames: vi.fn(async () => [
        { pageId: 'page-1', practices: ['The first', 'The last'] },
      ]),
      listPublishedJourneys: vi.fn(async () => []),
    },
  };
}
let api = fakeApi();

/** A platform whose KV holds these versions; `null` has none written yet. */
function platform(pieces: string | null, portals: string | null) {
  const held: Record<string, string | null> = {
    [CacheType.COLLECTION_ORG_CONTENT(ORG.id)]: pieces,
    [CacheType.COLLECTION_ORG_JOURNEYS(ORG.id)]: portals,
  };
  const get = async (key: string) =>
    Object.entries(held).find(([id]) => key.endsWith(id))?.[1] ?? null;
  return { env: { CACHE_KV: { get } } } as unknown as App.Platform;
}
const read = (at: App.Platform | undefined, have?: string) =>
  readOrgWords(api as never, at, ORG, have);

beforeEach(() => {
  api = fakeApi();
});

describe('readOrgWords', () => {
  it('a line for each piece that has a description, and the practices by portal', async () => {
    const { words } = await read(platform('1', '2'));
    expect(words?.lines.video).toBe('Lie down first.');
    expect(words?.lines).not.toHaveProperty('audio');
    expect(words?.lines.written?.length).toBeLessThanOrEqual(LINE_LETTERS);
    expect(words?.lines.written).toMatch(/Water…$/);
    expect(words?.portals).toEqual({ 'page-1': ['The first', 'The last'] });
  });

  it('asks for the pieces exactly as the catalogue does, so one answer serves both', async () => {
    await read(undefined);
    const mine = api.content.getPublicContent.mock.calls.map(String).sort();
    api = fakeApi();
    await readCatalogue(api as never, ORG, {}, ['kinds']);
    const its = api.content.getPublicContent.mock.calls.map(String).sort();
    expect(mine).toEqual(its);
  });

  it('asks the workers nothing when the ones held still stand', async () => {
    const { tag } = await read(platform('1', '2'));
    api = fakeApi();
    expect(await read(platform('1', '2'), tag ?? '')).toEqual({
      tag,
      words: null,
    });
    expect(api.content.getPublicContent).not.toHaveBeenCalled();
    expect(api.access.listPortalPracticeNames).not.toHaveBeenCalled();
  });

  it.each([
    ['a piece changed', '9', '2'],
    ['a portal changed', '1', '9'],
    ['the first write of all', '1', null],
  ])('%s: they are read again, under another tag', async (_what, pieces, portals) => {
    const { tag } = await read(platform('1', '2'));
    const next = await read(platform(pieces, portals), tag ?? '');
    expect(next.words).not.toBeNull();
    expect(next.tag).not.toBe(tag);
  });

  it('takes nothing to be unchanged when the versions cannot be read', async () => {
    const first = await read(undefined);
    expect(first.tag).toBeNull();
    expect(first.words).not.toBeNull();
    expect((await read(undefined, 'anything')).words).not.toBeNull();
  });

  it.each([
    ['a kind', () => api.content.getPublicContent],
    ['the names', () => api.access.listPortalPracticeNames],
  ])('is a failure when %s was not read, never fewer words', async (_what, of) => {
    (of() as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('500'));
    await expect(read(platform('1', '2'))).rejects.toThrow();
  });
});
