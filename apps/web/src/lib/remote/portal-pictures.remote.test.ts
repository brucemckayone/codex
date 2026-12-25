// @vitest-environment node

/**
 * A stage's picture and the guide's, on their way from the studio to the
 * worker: which picture, in which space, and a refusal that comes back as an
 * answer in the worker's own words.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

const host = vi.hoisted(() => ({ url: '' }));
vi.mock('$app/server', () => {
  const remote =
    (type: string) =>
    (...args: unknown[]) => {
      const run = args[args.length - 1] as (...a: unknown[]) => unknown;
      return Object.assign((...a: unknown[]) => run(...a), {
        __: { type, id: '', name: '' },
        schema: args[0],
      });
    };
  return {
    command: vi.fn(remote('command')),
    form: vi.fn(remote('form')),
    query: vi.fn(remote('query')),
    getRequestEvent: vi.fn(() => ({
      platform: { env: {} },
      cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
      url: new URL(host.url),
      locals: {},
    })),
  };
});

type Remote = ((input: Record<string, unknown>) => Promise<unknown>) & {
  schema: { safeParse(input: unknown): { success: boolean } };
};
const { uploadPortalPictureForm, removePortalPicture } = (await import(
  './journeys.remote'
)) as unknown as Record<
  'uploadPortalPictureForm' | 'removePortalPicture',
  Remote
>;

const ORG = '33333333-3333-4333-8333-333333333333';
const pageId = '44444444-4444-4444-8444-444444444444';
const stageId = '55555555-5555-4555-8555-555555555555';
const picture = () =>
  new File([new Uint8Array([1, 2, 3])], 'river.webp', { type: 'image/webp' });

let sent: { method: string; url: URL; body: unknown }[] = [];
/** The worker's answer about a picture; the space's own read always succeeds. */
function workerAnswers(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const headers = { 'Content-Type': 'application/json' };
      if (!url.pathname.endsWith('/pictures')) {
        const space = { data: { id: ORG, slug: 'space' } };
        return new Response(JSON.stringify(space), { headers });
      }
      sent.push({ method: init?.method ?? 'GET', url, body: init?.body });
      return status === 204
        ? new Response(null, { status })
        : new Response(JSON.stringify(body), { status, headers });
    })
  );
}
const asked = () => Object.fromEntries(sent[0]?.url.searchParams ?? []);

beforeEach(() => {
  sent = [];
  host.url = 'http://space.lvh.me:3000/studio';
});
afterEach(() => vi.unstubAllGlobals());

describe('uploadPortalPictureForm', () => {
  it.each([
    ['a stage', { for: 'stage', stageId }, { for: 'stage', stageId }],
    ['the guide', { for: 'guide' }, { for: 'guide' }],
    ['the guide, whatever else', { for: 'guide', stageId }, { for: 'guide' }],
  ])('%s: the file, in this space, by its name', async (_who, which, target) => {
    workerAnswers(200, { data: { pictureUrl: 'https://cdn/p/lg.webp' } });
    expect(
      await uploadPortalPictureForm({ pageId, ...which, picture: picture() })
    ).toEqual({ outcome: 'uploaded', pictureUrl: 'https://cdn/p/lg.webp' });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.method).toBe('POST');
    expect(sent[0]?.url.pathname).toContain(`/journeys/${pageId}/pictures`);
    expect(asked()).toEqual({ organizationId: ORG, ...target });
    const file = (sent[0]?.body as FormData).get('picture') as File;
    expect([file.name, file.type]).toEqual(['river.webp', 'image/webp']);
  });

  it('the form refuses a stage that is not named, and what is no picture', () => {
    const ok = (input: object) =>
      uploadPortalPictureForm.schema.safeParse({ pageId, ...input }).success;
    expect(ok({ for: 'stage', stageId, picture: picture() })).toBe(true);
    expect(ok({ for: 'guide', picture: picture() })).toBe(true);
    expect(ok({ for: 'stage', picture: picture() })).toBe(false);
    expect(ok({ for: 'cover', picture: picture() })).toBe(false);
    const heic = new File([''], 'a.heic', { type: 'image/heic' });
    expect(ok({ for: 'guide', picture: heic })).toBe(false);
  });
});

describe('removePortalPicture', () => {
  it('asks for that one to go', async () => {
    workerAnswers(204, null);
    expect(
      await removePortalPicture({ pageId, for: 'stage', stageId })
    ).toEqual({ outcome: 'removed' });
    expect(sent[0]?.method).toBe('DELETE');
    expect(asked()).toEqual({ organizationId: ORG, for: 'stage', stageId });
  });

  it('a stage has to be named', () => {
    const { schema } = removePortalPicture;
    expect(schema.safeParse({ pageId, for: 'stage' }).success).toBe(false);
    expect(schema.safeParse({ pageId, for: 'guide' }).success).toBe(true);
  });
});

describe.each([
  [
    'upload',
    () => uploadPortalPictureForm({ pageId, for: 'guide', picture: picture() }),
  ],
  ['remove', () => removePortalPicture({ pageId, for: 'guide' })],
])('%s', (_name, act) => {
  it.each([
    [400, 'This file is not a picture'],
    [404, 'This stage is not in this portal'],
    [429, 'Too many requests'],
  ])('a %i is an answer, in the worker’s words', async (status, message) => {
    workerAnswers(status, { error: { code: 'X', message } });
    expect(await act()).toEqual({ outcome: 'failed', message });
  });

  it('a failure is not a refusal: it throws', async () => {
    workerAnswers(500, { error: { code: 'X', message: 'secret' } });
    await expect(act()).rejects.toThrow();
  });

  it('off a space nothing is sent', async () => {
    host.url = 'http://lvh.me:3000/studio';
    workerAnswers(200, { data: { pictureUrl: 'x' } });
    expect(await act()).toMatchObject({ outcome: 'failed' });
    expect(sent).toHaveLength(0);
  });
});
