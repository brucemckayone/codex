// @vitest-environment node

/**
 * A cover's drawings on their way from the studio's browser to the worker:
 * each crosses as a data URL and arrives as a file, and a refusal comes back
 * as an answer the control can put into words.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawnPicture, fileFromDataUrl } from '$lib/server/data-url-file';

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
const lastArg = (args: unknown[]) =>
  args[args.length - 1] as (...args: unknown[]) => unknown;
const makeRemote = (type: string, fn: (...args: unknown[]) => unknown) =>
  Object.assign((...args: unknown[]) => fn(...args), {
    __: { type, id: '', name: '' },
  });
vi.mock('$app/server', () => ({
  command: vi.fn((...args: unknown[]) => makeRemote('command', lastArg(args))),
  form: vi.fn((...args: unknown[]) => makeRemote('form', lastArg(args))),
  query: vi.fn((...args: unknown[]) => makeRemote('query', lastArg(args))),
  getRequestEvent: vi.fn(() => ({
    platform: { env: {} },
    cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
    url: new URL('http://space.lvh.me:3000/studio'),
    locals: {},
  })),
}));

const { uploadCoverEngraving } = (await import(
  './journeys.remote'
)) as unknown as {
  uploadCoverEngraving: (input: Record<string, string>) => Promise<unknown>;
};

const ORG = '33333333-3333-4333-8333-333333333333';
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const WEBP = 'data:image/webp;base64,UklGRgAAAABXRUJQ';
const SENT = {
  pageId: '44444444-4444-4444-8444-444444444444',
  coverKey: 'courses/c/cover/1400x933-0a1b2c3d',
  inks: 'ink1',
  paper: PNG,
  dark: WEBP,
};

let upload: { url: URL; body: FormData } | undefined;
/** The worker's answer to the upload; the org's own read always succeeds. */
function workerAnswers(status: number, body: unknown) {
  upload = undefined;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const json = (data: unknown, code = 200) =>
        new Response(JSON.stringify(data), {
          status: code,
          headers: { 'Content-Type': 'application/json' },
        });
      if (!url.pathname.endsWith('/cover/engraving'))
        return json({ data: { id: ORG, slug: 'space' } });
      upload = { url, body: init?.body as FormData };
      return json(body, status);
    })
  );
}

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

describe('uploadCoverEngraving', () => {
  it('sends both files, and says which cover they are of', async () => {
    const coverEngraving = { paper: 'p', dark: 'd', inks: 'ink1' };
    workerAnswers(200, { data: { coverEngraving } });
    expect(await uploadCoverEngraving(SENT)).toEqual({
      ok: true,
      coverEngraving,
    });
    expect(Object.fromEntries(upload?.url.searchParams ?? [])).toEqual({
      organizationId: ORG,
      inks: 'ink1',
      coverKey: SENT.coverKey,
    });
    const paper = upload?.body.get('paper') as File;
    const dark = upload?.body.get('dark') as File;
    expect([paper.name, paper.type]).toEqual(['paper.png', 'image/png']);
    expect([dark.name, dark.type]).toEqual(['dark.webp', 'image/webp']);
    expect([...new Uint8Array(await paper.arrayBuffer())]).toEqual([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
  });

  it.each([
    [409, 'changed', 'The cover has changed since this was drawn.'],
    [400, 'refused', 'The dark drawing is too heavy to put on a page.'],
    [404, 'refused', 'This portal has no cover'],
    [429, 'busy', 'Too many requests'],
  ])("a %i is '%s', in the worker's words", async (status, why, message) => {
    workerAnswers(status, { error: { code: 'X', message } });
    expect(await uploadCoverEngraving(SENT)).toEqual({
      ok: false,
      why,
      message,
    });
  });

  it('a failure is not a refusal: it throws', async () => {
    workerAnswers(500, { error: { code: 'X', message: 'secret' } });
    await expect(uploadCoverEngraving(SENT)).rejects.toThrow();
  });
});

describe('a drawn picture as a data URL', () => {
  const picture = drawnPicture(['image/webp', 'image/png'], 300);

  it('is one of the kinds asked for, and no larger', () => {
    expect(picture.safeParse(PNG).success).toBe(true);
    expect(picture.safeParse(WEBP).success).toBe(true);
    for (const no of [
      'data:image/svg+xml;base64,AAAA',
      'data:text/html;base64,AAAA',
      'https://elsewhere.example/a.png',
      'data:image/png;base64,<script>',
      `data:image/png;base64,${'A'.repeat(600)}`,
    ])
      expect(picture.safeParse(no).success, no.slice(0, 40)).toBe(false);
  });

  it('becomes a file with its own ending', () => {
    expect(fileFromDataUrl(WEBP, 'wide').name).toBe('wide.webp');
  });
});
