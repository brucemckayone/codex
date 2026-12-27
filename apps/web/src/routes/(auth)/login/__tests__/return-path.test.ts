// @vitest-environment node

/**
 * Signing in sends a person back to the page they came from, and only to a
 * page of this same address. What counts as one is `safeReturnPath`'s to say
 * (`@codex/urls`, with its own tests); these pin that the action asks it.
 */
import { isRedirect } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock('$lib/server/api', () => ({
  serverApiUrl: () => 'http://auth.test',
}));

const { actions } = await import('../+page.server');

/** Sign in with this `redirect` in the form; where it sends the person. */
async function signIn(redirect?: string): Promise<string> {
  const form = new FormData();
  form.set('email', 'sam@example.com');
  form.set('password', 'a-password-1');
  if (redirect !== undefined) form.set('redirect', redirect);
  const url = new URL('http://space.example.com/login');
  try {
    await actions.default({
      request: new Request(url, { method: 'POST', body: form }),
      url,
      cookies: { set: vi.fn() },
      platform: undefined,
    } as never);
  } catch (thrown) {
    if (isRedirect(thrown)) return thrown.location;
    throw thrown;
  }
  throw new Error('signing in did not send the person on');
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: 200 }))
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('where signing in goes next', () => {
  it('goes back to the page asked for, with its choices', async () => {
    expect(await signIn('/pricing?tierId=7f1c&billingInterval=year')).toBe(
      '/pricing?tierId=7f1c&billingInterval=year'
    );
  });

  it('goes to the Library when no page is asked for', async () => {
    expect(await signIn()).toBe('/library');
    expect(await signIn('')).toBe('/library');
  });

  it.each([
    'https://elsewhere.example/x',
    '//elsewhere.example/x',
    '/\\elsewhere.example/x',
    '/\t/elsewhere.example/x',
    '/.//elsewhere.example/x',
    '/login?redirect=/login',
  ])('goes to the Library instead of %j', async (redirect) => {
    expect(await signIn(redirect)).toBe('/library');
  });
});
