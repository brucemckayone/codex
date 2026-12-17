/**
 * The org's address — server load (Org Home epics 5 and 12).
 *
 * Locks the branch: someone inside (follows, bought or a member: the layout's
 * `inside`) gets For you; everyone else gets the Front (Codex-4mxee.12.1).
 * The branch comes BEFORE any read, so neither page pays for the other's
 * reads, and an unknown slug fans out to nothing. What the Front itself
 * reads, awaits and streams is `$lib/server/front`'s, tested there. For you
 * reads nothing here since part 10.10 (Codex-4mxee.10.10): it is drawn from
 * the org's sets (`$lib/org-copy/views/for-you`, tested there).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

// The Front's reads are one module, so "started none of them" is one spy.
// The server API every read goes through records each call it is asked
// for, and answers nothing.
const { loadFrontMock, createServerApiMock, calls } = vi.hoisted(() => {
  const calls: string[] = [];
  const api = () =>
    new Proxy(
      {},
      {
        get: (_, group) =>
          new Proxy(
            {},
            {
              get:
                (_, read) =>
                async (..._args: unknown[]) => {
                  calls.push(`${String(group)}.${String(read)}`);
                  return undefined;
                },
            }
          ),
      }
    );
  return { loadFrontMock: vi.fn(), createServerApiMock: vi.fn(api), calls };
});
vi.mock('$lib/server/front', () => ({ loadFront: loadFrontMock }));
vi.mock('$lib/server/api', () => ({ createServerApi: createServerApiMock }));

// Derived from the real shared presets rather than hand-typed, so changing a
// preset can fail this test.
vi.mock('$lib/server/cache', async () => {
  const { CACHE_PRESETS } = await import('@codex/constants');
  return {
    CACHE_HEADERS: {
      PRIVATE: { 'Cache-Control': CACHE_PRESETS.private },
      DYNAMIC_PUBLIC: { 'Cache-Control': CACHE_PRESETS.public },
    },
  };
});

type LoadInput = Parameters<typeof import('../+page.server').load>[0];

const ORG_ID = 'org-1';
const ORG_SLUG = 'bruce-studio';

const baseInput = (inside = false): LoadInput =>
  ({
    params: { slug: ORG_SLUG },
    parent: async () => ({ org: { id: ORG_ID, slug: ORG_SLUG }, inside }),
    setHeaders: vi.fn(),
    depends: vi.fn(),
    locals: { user: inside ? { id: 'user-1' } : null },
    platform: { env: {} },
    cookies: { get: vi.fn(() => undefined) },
    url: new URL('http://bruce-studio.lvh.me:3000/'),
  }) as unknown as LoadInput;

const FRONT = { pieces: [], portals: [] };

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  loadFrontMock.mockResolvedValue(FRONT);
});

describe('org address +page.server.ts — For you or the Front', () => {
  it('serves For you to someone inside, with no worker call beyond the org read', async () => {
    const { readPlace } = await import('$lib/server/org-place');
    await readPlace(baseInput(true) as never);
    const orgRead = [...calls];
    calls.length = 0;

    const { load } = await import('../+page.server');
    const result = await load(baseInput(true));

    expect(result).toEqual({
      view: 'for-you',
      now: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      picksMemory: null,
    });
    expect(calls).toEqual(orgRead);
    expect(loadFrontMock).not.toHaveBeenCalled();
  });

  it('hands For you the picks memory the request carries, the browser’s cookie first', async () => {
    const input = baseInput(true);
    const jar: Record<string, string> = { 'codex-fy-picks': '2026-12-01.old' };
    (input.cookies.get as ReturnType<typeof vi.fn>).mockImplementation(
      (name: string) => jar[name]
    );
    const { load } = await import('../+page.server');
    expect(await load(input)).toMatchObject({ picksMemory: '2026-12-01.old' });
    jar['codex-fy-picked'] = '2026-12-13.new';
    expect(await load(input)).toMatchObject({ picksMemory: '2026-12-13.new' });
  });

  it('serves the Front to everyone else', async () => {
    const input = baseInput(false);
    const { load } = await import('../+page.server');
    const result = await load(input);

    expect(result).toMatchObject({ view: 'front', ...FRONT });
    expect(loadFrontMock).toHaveBeenCalledWith(
      expect.objectContaining({
        platform: input.platform,
        org: expect.objectContaining({ id: ORG_ID, slug: ORG_SLUG }),
      })
    );
  });

  // Codex-4mxee.13.1: a Front read that falls back to an empty value marks
  // the request, so the edge keeps no copy of a page that is not whole.
  it("marks the request when one of the Front's reads fails", async () => {
    const input = baseInput(false);
    loadFrontMock.mockImplementation(
      async ({ onFail }: { onFail?: (part: string) => void }) => {
        onFail?.('topics');
        return FRONT;
      }
    );
    const { load } = await import('../+page.server');
    await load(input);

    expect(input.locals.notKept).toEqual(['topics']);
  });

  it.each([
    ['For you', true],
    ['the Front', false],
  ])('sends %s private: a kept copy is the edge step’s, never the page’s header', async (_, inside) => {
    const input = baseInput(inside);
    const { load } = await import('../+page.server');
    await load(input);

    expect(input.setHeaders).toHaveBeenCalledWith(
      expect.objectContaining({
        'Cache-Control': expect.stringContaining('private'),
      })
    );
  });
});

describe('org address +page.server.ts — an unknown slug costs nothing', () => {
  it('reads nothing when parent() rejects with the layout 404', async () => {
    const input = baseInput();
    const notFound = Object.assign(new Error('Not found'), { status: 404 });
    (input as { parent: () => Promise<unknown> }).parent = async () => {
      throw notFound;
    };

    const { load } = await import('../+page.server');
    await expect(load(input)).rejects.toBe(notFound);

    expect(loadFrontMock).not.toHaveBeenCalled();
    expect(input.setHeaders).not.toHaveBeenCalled();
  });
});
