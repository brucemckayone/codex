// @vitest-environment node

/**
 * `uploadFrontPoster` (Codex-4mxee.12.3): the studio's baked poster crosses
 * the command as three data URLs (a File cannot cross one) and reaches
 * organization-api as three files under the colours it was drawn in; a
 * refusal keeps the worker's words. One call, the write: the studio re-reads
 * its settings itself (Codex-luo5q).
 *
 * From the REAL api client: only `fetch` is stubbed, as in
 * branding-film-refusal-forwarding.test.ts.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$lib/observability', () => ({
  logger: {
    startTimer: vi.fn(() => ({ end: vi.fn() })),
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock('$lib/server/api', async () => vi.importActual('$lib/server/api'));

const makeRemote = (type: string, fn: (...args: unknown[]) => unknown) =>
  Object.assign((...args: unknown[]) => fn(...args), {
    __: { type, id: '', name: '' },
  });
const lastArg = (args: unknown[]) =>
  args[args.length - 1] as (...args: unknown[]) => unknown;
vi.mock('$app/server', () => ({
  command: vi.fn((...args: unknown[]) => makeRemote('command', lastArg(args))),
  form: vi.fn((...args: unknown[]) => makeRemote('form', lastArg(args))),
  query: vi.fn((...args: unknown[]) => makeRemote('query', lastArg(args))),
  getRequestEvent: vi.fn(() => ({
    platform: { env: {} },
    cookies: { get: vi.fn(() => 'session-1'), set: vi.fn(), delete: vi.fn() },
  })),
}));

const remote = (await import('./branding.remote')) as unknown as {
  uploadFrontPoster: (input: {
    orgId: string;
    colours: string;
    wide: string;
    tall: string;
    share: string;
  }) => Promise<unknown>;
};

const ORG_ID = '33333333-3333-4333-8333-333333333333';
const COLOURS = '0123456789abcdef';
const asDataUrl = (text: string) =>
  `data:image/webp;base64,${Buffer.from(text).toString('base64')}`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('uploadFrontPoster', () => {
  it('sends the three files, decoded, under their colours, in one call', async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ data: { front: null } })
    );
    vi.stubGlobal('fetch', fetch);

    await remote.uploadFrontPoster({
      orgId: ORG_ID,
      colours: COLOURS,
      wide: asDataUrl('wide bytes'),
      tall: asDataUrl('tall bytes'),
      share: asDataUrl('share bytes'),
    });

    const posts = fetch.mock.calls.filter(([url]) =>
      url.includes('/front-poster')
    );
    expect(posts).toHaveLength(1);
    const [url, init] = posts[0] ?? [];
    expect(new URL(url ?? '').searchParams.get('colours')).toBe(COLOURS);
    const body = init?.body as FormData;
    for (const field of ['wide', 'tall', 'share']) {
      const part = body.get(field) as File;
      expect(part.type).toBe('image/webp');
      expect(await part.text()).toBe(`${field} bytes`);
    }
  });

  it("keeps a refusal's words for the studio", async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json(
          { error: { code: 'VALIDATION_ERROR', message: 'Not a picture' } },
          { status: 400 }
        )
      )
    );

    await expect(
      remote.uploadFrontPoster({
        orgId: ORG_ID,
        colours: COLOURS,
        wide: asDataUrl('w'),
        tall: asDataUrl('t'),
        share: asDataUrl('s'),
      })
    ).rejects.toMatchObject({
      status: 400,
      body: { message: 'Not a picture' },
    });
  });
});
