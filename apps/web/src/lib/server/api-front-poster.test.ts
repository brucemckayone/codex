// @vitest-environment node
/**
 * `api.org.uploadFrontPoster` (Codex-4mxee.12.3): the studio's baked poster
 * reaches organization-api's route (workers/organization-api/src/routes/
 * settings.ts, `POST /branding/front-poster?colours=`) as one multipart body
 * with its three named files, each with a filename (the re-forward rule of
 * `forwardMultipartUpload`), and the caller's session.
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

// The test setup mocks `$lib/server/api` for every file; this needs the real one.
const { createServerApi } =
  await vi.importActual<typeof import('./api')>('./api');

const ORG = '11111111-1111-4111-8111-111111111111';
const COLOURS = '0123456789abcdef';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api.org.uploadFrontPoster', () => {
  it('posts the three files, named, under their colours, with the session', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ url, init });
        return Response.json({ data: { front: null } });
      })
    );
    const cookies = { get: vi.fn(() => 'session-1') };
    const api = createServerApi({ env: {} } as never, cookies as never);
    const file = (name: string) => new File([name], '', { type: 'image/webp' });

    await api.org.uploadFrontPoster(ORG, COLOURS, {
      wide: file('wide'),
      tall: file('tall'),
      share: file('share'),
    });

    const [call] = calls;
    expect(call).toBeDefined();
    const url = new URL(call?.url ?? '');
    expect(url.pathname).toBe(
      `/api/organizations/${ORG}/settings/branding/front-poster`
    );
    expect(url.searchParams.get('colours')).toBe(COLOURS);
    expect(call?.init.method).toBe('POST');
    expect(new Headers(call?.init.headers).get('cookie')).toContain(
      'session-1'
    );
    const body = call?.init.body as FormData;
    for (const field of ['wide', 'tall', 'share']) {
      const part = body.get(field);
      expect(part).toBeInstanceOf(File);
      expect((part as File).name).toBe(`${field}.webp`);
      expect(await (part as File).text()).toBe(field);
    }
  });
});
