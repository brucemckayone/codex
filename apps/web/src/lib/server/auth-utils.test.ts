/**
 * Signing out ends the session on the server too. BetterAuth refuses (403) a
 * cookie-carrying request with no trusted Origin, and a server's own fetch
 * sends none: every sign-out was refused, unseen, and the session stayed
 * usable after the browser had forgotten it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const log = vi.hoisted(() => ({
  error: vi.fn(),
  warn: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
}));
vi.mock('$lib/observability', () => ({ logger: log }));
vi.mock('./api', () => ({
  serverApiUrl: () => 'http://auth.test',
  buildAuthForwardingCookie: (token: string) => `codex-session=${token}`,
}));

import { invalidateAuthSession } from './auth-utils';

const ORIGIN = 'https://of-blood-and-bones.revelations.studio';
const fetched = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', fetched);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('invalidateAuthSession', () => {
  it("sends the page's origin beside the session, and says nothing when it is accepted", async () => {
    fetched.mockResolvedValue(new Response('{}', { status: 200 }));
    await invalidateAuthSession(undefined, 'token', ORIGIN);

    const [url, init] = fetched.mock.calls[0] ?? [];
    expect(url).toBe('http://auth.test/api/auth/sign-out');
    const headers = new Headers(init.headers);
    expect(headers.get('origin')).toBe(ORIGIN);
    expect(headers.get('cookie')).toBe('codex-session=token');
    expect(log.error).not.toHaveBeenCalled();
  });

  it('logs a refusal, without the token, and still lets the sign-out go on', async () => {
    fetched.mockResolvedValue(new Response('{}', { status: 403 }));
    await expect(
      invalidateAuthSession(undefined, 'token', ORIGIN)
    ).resolves.toBeUndefined();
    expect(log.error).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.error.mock.calls)).toContain('403');
    expect(JSON.stringify(log.error.mock.calls)).not.toContain('token"');
  });

  it('an unreachable auth worker is logged, never thrown', async () => {
    fetched.mockRejectedValue(new Error('connection refused'));
    await expect(
      invalidateAuthSession(undefined, 'token', ORIGIN)
    ).resolves.toBeUndefined();
    expect(log.warn).toHaveBeenCalledTimes(1);
  });
});
