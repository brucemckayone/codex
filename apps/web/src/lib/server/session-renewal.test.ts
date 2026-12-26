import { CACHE_PRESETS, COOKIES } from '@codex/constants';
import type { RequestEvent } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import type { SessionData } from '$lib/types';
import { followRenewal } from './session-renewal';

const NOW = Date.parse('2026-12-26T20:00:00Z');
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const DAY = 24 * 60;

const session = (signedIn: number, renewed: number): SessionData => ({
  id: 's',
  userId: 'u',
  token: 't',
  expiresAt: ago(-7 * DAY),
  ipAddress: null,
  userAgent: null,
  createdAt: ago(signedIn),
  updatedAt: ago(renewed),
});

/** What the answer sets, once the renewal has been followed. */
function brought({
  of = session(3 * DAY, 0) as SessionData | null,
  held = 'token.signature' as string | null,
  cache = CACHE_PRESETS.private as string | null,
  own = null as string | null,
} = {}): string[] {
  const response = new Response('');
  if (cache) response.headers.set('cache-control', cache);
  if (own) response.headers.append('set-cookie', own);
  const event = {
    cookies: {
      get: (name: string) =>
        name === COOKIES.SESSION_NAME ? (held ?? undefined) : undefined,
      serialize: (name: string, value: string, options: object) =>
        `${name}=${value}; ${JSON.stringify(options)}`,
    },
    platform: { env: { ENVIRONMENT: 'production' } },
    request: new Request('https://films.revelations.studio/', {
      headers: { host: 'films.revelations.studio' },
    }),
  } as unknown as RequestEvent;
  followRenewal(event, of, response, NOW);
  return response.headers.getSetCookie();
}

describe('the browser’s cookie follows a renewed session', () => {
  it('for as long again, on every space, with nothing else changed', () => {
    const [cookie, ...others] = brought();
    expect(others).toEqual([]);
    expect(cookie).toContain(`${COOKIES.SESSION_NAME}=token.signature; `);
    expect(JSON.parse(cookie?.split('; ')[1] ?? '')).toMatchObject({
      maxAge: COOKIES.SESSION_MAX_AGE,
      domain: '.revelations.studio',
      httpOnly: true,
      secure: true,
      path: '/',
    });
  });

  it.each([
    ['private', CACHE_PRESETS.private],
    ['never stored', CACHE_PRESETS.fresh],
  ])('on an answer that is %s', (_what, cache) => {
    expect(brought({ cache })).toHaveLength(1);
  });

  it.each([
    ['anybody may keep', CACHE_PRESETS.public],
    ['anybody may keep, and must ask about', CACHE_PRESETS['per-viewer']],
    ['is kept for an hour', CACHE_PRESETS.static],
    ['says nothing of it', null],
  ])('never on one that %s', (_what, cache) => {
    expect(brought({ cache })).toEqual([]);
  });

  it('not when it was renewed before, nor when they have only signed in', () => {
    expect(brought({ of: session(3 * DAY, 6) })).toEqual([]);
    expect(brought({ of: session(1, 1) })).toEqual([]);
    expect(brought({ of: session(0, 0) })).toEqual([]);
  });

  it('a few minutes later still, for a visit that was lost', () => {
    expect(brought({ of: session(3 * DAY, 4) })).toHaveLength(1);
  });

  it('not for somebody the auth worker does not know, or with no cookie', () => {
    expect(brought({ of: null })).toEqual([]);
    expect(brought({ held: null })).toEqual([]);
  });

  it('leaves what the answer says of it: signed out stays signed out', () => {
    const own = `${COOKIES.SESSION_NAME}=; Max-Age=0; Path=/`;
    expect(brought({ own })).toEqual([own]);
    expect(brought({ own: 'theme=dark; Path=/' })).toHaveLength(2);
  });
});

it('a visit renews a session before it runs out', () => {
  // At the same length it is due as the session ends, and never comes.
  expect(COOKIES.SESSION_RENEW_AGE).toBeLessThan(COOKIES.SESSION_MAX_AGE);
});
