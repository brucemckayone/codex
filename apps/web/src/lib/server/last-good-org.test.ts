// @vitest-environment node
/**
 * A space whose public details could not be read stands on the last good ones
 * (Codex-r2i13): with its brand and its look, and up. Read through the real
 * api, as every caller does.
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

// The test setup mocks `$lib/server/api` for every file; this needs the real one.
const { createServerApi } =
  await vi.importActual<typeof import('./api')>('./api');
const { forgetGoodOrgs, KEEP_MS, MOST } = await import('./last-good-org');

const whole = (slug: string, primary = '#a50e14') => ({
  id: `id-of-${slug}`,
  slug,
  name: slug,
  description: null,
  logoUrl: null,
  brandColors: { primary },
  partial: false,
});

type Answer = () => Response | Promise<Response>;
let answer: Answer;
const says =
  (data: unknown): Answer =>
  () =>
    Response.json({ data });
const fails =
  (status: number, code?: string): Answer =>
  () =>
    code
      ? Response.json({ error: { code, message: 'no' } }, { status })
      : new Response('no', { status });
const down: Answer = () => Promise.reject(new TypeError('fetch failed'));

const read = (slug: string) =>
  createServerApi(
    { env: {} } as never,
    { get: vi.fn() } as never
  ).org.getPublicInfo(slug);

beforeEach(() => {
  forgetGoodOrgs();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve().then(() => answer()))
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a space’s public details', () => {
  it.each([
    ['the worker broke', fails(500, 'INTERNAL_ERROR')],
    ['it was too busy', fails(429, 'RATE_LIMIT_EXCEEDED')],
    ['nothing answered', down],
    ['the route was not there, which is not "no such space"', fails(404)],
  ])('stand on the last good ones when %s', async (_, failure) => {
    answer = says(whole('marrow'));
    await read('marrow');
    answer = failure;

    // Said to be partial, so that no copy of the page is kept.
    expect(await read('marrow')).toEqual({ ...whole('marrow'), partial: true });
  });

  it('stand on them too when only a part could be read', async () => {
    answer = says(whole('marrow'));
    await read('marrow');
    answer = says({
      ...whole('marrow'),
      brandColors: undefined,
      partial: true,
    });

    expect((await read('marrow')).brandColors).toEqual({ primary: '#a50e14' });
  });

  it('are the new ones as soon as they can be read', async () => {
    answer = says(whole('marrow'));
    await read('marrow');
    answer = down;
    await read('marrow');
    answer = says(whole('marrow', '#0b5d3b'));

    expect(await read('marrow')).toEqual(whole('marrow', '#0b5d3b'));
    answer = down;
    expect((await read('marrow')).brandColors?.primary).toBe('#0b5d3b');
  });

  it('fail as before for a space never read here, and for another one', async () => {
    answer = says(whole('marrow'));
    await read('marrow');
    answer = fails(500, 'INTERNAL_ERROR');

    await expect(read('studio-alpha')).rejects.toMatchObject({ status: 500 });
  });

  it('say a part is missing, as before, where nothing whole was ever read', async () => {
    answer = says({ ...whole('marrow'), partial: true });
    await read('marrow');
    expect((await read('marrow')).partial).toBe(true);
    answer = down;
    await expect(read('marrow')).rejects.toThrow();
  });

  it('go when the space does', async () => {
    answer = says(whole('marrow'));
    await read('marrow');
    answer = fails(404, 'NOT_FOUND');
    await expect(read('marrow')).rejects.toMatchObject({ status: 404 });
    answer = down;
    await expect(read('marrow')).rejects.toThrow();
  });

  it('are not kept for ever', async () => {
    answer = says(whole('marrow'));
    await read('marrow');
    answer = down;
    vi.setSystemTime(Date.now() + KEEP_MS - 1000);
    expect((await read('marrow')).slug).toBe('marrow');
    vi.setSystemTime(Date.now() + 2000);
    await expect(read('marrow')).rejects.toThrow();
  });

  it('are kept for so many spaces, the ones read last', async () => {
    for (let i = 0; i <= MOST; i += 1) {
      answer = says(whole(`space-${i}`));
      await read(`space-${i}`);
      // The first is read again and again: it is not the one to go.
      answer = says(whole('space-0'));
      await read('space-0');
    }
    answer = down;
    expect((await read('space-0')).slug).toBe('space-0');
    expect((await read(`space-${MOST}`)).slug).toBe(`space-${MOST}`);
    await expect(read('space-1')).rejects.toThrow();
  });

  it('are each reader’s own: what one page does to them is not the next one’s', async () => {
    answer = says(whole('marrow'));
    await read('marrow');
    answer = down;
    const first = await read('marrow');
    if (first.brandColors) first.brandColors.primary = 'changed';
    expect((await read('marrow')).brandColors?.primary).toBe('#a50e14');
  });
});
