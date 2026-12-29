// @vitest-environment node

/**
 * Signing out in a space stays in that space: it leads to the space's own
 * sign-in, not to the platform's. Everywhere else it leads to the platform's.
 */
import { isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { invalidateAuthSession, takeCookies } = vi.hoisted(() => ({
  invalidateAuthSession: vi.fn(async () => {}),
  takeCookies: vi.fn(),
}));
vi.mock('$lib/server/auth-utils', () => ({ invalidateAuthSession }));
vi.mock('$lib/server/session-cookies', () => ({ takeCookies }));

const { actions } = await import('../+page.server');

/** Sign out at this address; the whole address the browser goes to next. */
async function signOutAt(origin: string, session?: string): Promise<string> {
  const url = new URL('/logout', origin);
  try {
    await actions.default({
      request: new Request(url, { method: 'POST' }),
      url,
      cookies: { get: () => session },
      platform: undefined,
    } as never);
  } catch (thrown) {
    if (isRedirect(thrown)) return new URL(thrown.location, url).href;
    throw thrown;
  }
  throw new Error('signing out did not send the person on');
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('where signing out leads', () => {
  it.each([
    'https://of-blood-and-bones.revelations.studio',
    'https://studio-alpha.dev.revelations.studio',
    'http://studio-alpha.lvh.me:3000',
  ])('in a space, to its own sign-in: %s', async (space) => {
    expect(await signOutAt(space)).toBe(`${space}/login?logout=1`);
  });

  it.each([
    ['the platform', 'https://revelations.studio'],
    ['www', 'https://www.revelations.studio'],
    ['the creators’ pages', 'https://creators.revelations.studio'],
    ['a reserved name', 'https://auth.revelations.studio'],
  ])('from %s, to the platform’s', async (_name, origin) => {
    expect(await signOutAt(origin)).toBe(
      'https://revelations.studio/login?logout=1'
    );
  });

  it('ends the session and takes the cookies before it leads anywhere', async () => {
    const space = 'https://of-blood-and-bones.revelations.studio';
    await signOutAt(space, 'token-1');

    expect(invalidateAuthSession).toHaveBeenCalledWith(
      undefined,
      'token-1',
      space
    );
    expect(takeCookies).toHaveBeenCalledOnce();
  });
});
