// @vitest-environment node

/**
 * A forgotten password, as the auth worker is asked: the two bodies, word for
 * word. BetterAuth wants `newPassword` and answers 400 to `password`. Its own
 * end of the same two calls, link and all, is held by workers/auth
 * `new-password.test.ts`.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const event = vi.hoisted(() => ({
  platform: undefined,
  url: new URL('http://marrow.lvh.me:3000/_app/remote/x/forgotPasswordForm'),
}));
// Marked as SvelteKit marks one: it checks every export of a remote file.
const remote = vi.hoisted(() => (type: string) => (...args: unknown[]) => {
  const run = args.at(-1) as (...given: unknown[]) => unknown;
  const marked = (...given: unknown[]) => run(...given);
  return Object.assign(marked, { __: { type, id: '', name: '' } });
});
vi.mock('$app/server', () => ({
  form: remote('form'),
  query: remote('query'),
  getRequestEvent: () => event,
}));

type Form = (data: Record<string, string>) => Promise<unknown>;
const { forgotPasswordForm, resetPasswordForm } = (await import(
  './auth.remote'
)) as unknown as { forgotPasswordForm: Form; resetPasswordForm: Form };

const asked = vi.fn<typeof fetch>();
/** The one call made: its path, and its body as sent. */
function call() {
  expect(asked).toHaveBeenCalledTimes(1);
  const [url, init] = asked.mock.calls[0] ?? [];
  return [new URL(String(url)).pathname, JSON.parse(String(init?.body))];
}
const fresh = {
  token: 'the-token',
  _password: 'a-password-2',
  _confirmPassword: 'a-password-2',
};

beforeEach(() => {
  asked.mockReset().mockImplementation(async () => Response.json({}));
  vi.stubGlobal('fetch', asked);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('asks for a link with the email and nothing else', async () => {
  await forgotPasswordForm({ email: 'sam@example.test' });
  expect(call()).toEqual([
    '/api/auth/request-password-reset',
    { email: 'sam@example.test' },
  ]);
});

it('sets the new password under the name that is read', async () => {
  expect(await resetPasswordForm(fresh)).toEqual({ success: true });
  expect(call()).toEqual([
    '/api/auth/reset-password',
    { token: 'the-token', newPassword: 'a-password-2' },
  ]);
});

it('says so when the link no longer works', async () => {
  asked.mockResolvedValue(
    Response.json({ message: 'Invalid token' }, { status: 400 })
  );
  expect(await resetPasswordForm(fresh)).toEqual({
    success: false,
    error: 'Invalid token',
  });
});
