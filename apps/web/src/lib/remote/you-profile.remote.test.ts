// @vitest-environment node

/**
 * Changing a password on a space's own page: the auth worker is told which
 * space, so the email that says so carries that space's name.
 *
 * `$app/server` is mocked so the remote runs as a plain function, as in
 * `subscription.payouts.remote.test.ts`.
 */
import { afterEach, expect, it, vi } from 'vitest';

const SPACE = 'https://still-water.revelations.studio';
vi.mock('$lib/server/api', () => ({
  buildAuthForwardingCookie: () => 'session=a',
  createServerApi: vi.fn(),
  serverApiUrl: () => 'http://auth',
}));
vi.mock('$app/server', () => {
  const remote = (...args: unknown[]) =>
    Object.assign(args.at(-1) as object, { __: { type: 'form', id: '' } });
  return {
    form: remote,
    query: remote,
    command: remote,
    getRequestEvent: () => ({
      platform: { env: { ENVIRONMENT: 'development' } },
      cookies: { get: () => 'a-session', set: vi.fn() },
      request: new Request(`${SPACE}/you`, { headers: { origin: SPACE } }),
      url: new URL(`${SPACE}/you`),
    }),
  };
});

afterEach(() => vi.unstubAllGlobals());

it('says which space the password was changed on', async () => {
  const asked = vi.fn(async () => new Response('{}'));
  vi.stubGlobal('fetch', asked);
  const { changeYourPassword } = (await import(
    './you-profile.remote'
  )) as unknown as { changeYourPassword: (data: unknown) => Promise<unknown> };

  expect(
    await changeYourPassword({ _currentPassword: 'a', _newPassword: 'b' })
  ).toEqual({ ok: true });
  const [address, init] = asked.mock.calls[0] as unknown as [
    string,
    RequestInit,
  ];
  expect(address).toMatch(/\/api\/auth\/change-password$/);
  expect(new Headers(init.headers).get('X-Joined-From')).toBe(`${SPACE}/`);
});

it.each([
  ['ticked', true, true],
  ['not ticked', false, false],
  ['not sent at all, as a browser does with an empty box', undefined, false],
])('"sign out my other devices" %s', async (_, signOutOthers, asks) => {
  const asked = vi.fn(async () => new Response('{}'));
  vi.stubGlobal('fetch', asked);
  const { changeYourPassword } = (await import(
    './you-profile.remote'
  )) as unknown as { changeYourPassword: (data: unknown) => Promise<unknown> };

  await changeYourPassword({
    _currentPassword: 'old',
    _newPassword: 'new',
    signOutOthers,
  });

  const [, init] = asked.mock.calls[0] as unknown as [string, RequestInit];
  expect(JSON.parse(String(init.body))).toEqual({
    currentPassword: 'old',
    newPassword: 'new',
    revokeOtherSessions: asks,
  });
});
