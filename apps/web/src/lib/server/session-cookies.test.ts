import { CACHE_PRESETS, COOKIES } from '@codex/constants';
import type { RequestEvent } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';
import type { SessionData } from '$lib/types';
import { bringCookies, takeCookies, type WhoIsHere } from './session-cookies';

const NOW = Date.parse('2026-12-26T20:00:00Z');
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const DAY = 24 * 60;

/** Sam, who signed in and had it renewed so many minutes ago. */
const sam = (signedIn = 3 * DAY, renewed = 0): WhoIsHere => ({
  userId: 'sam',
  session: {
    id: 's',
    userId: 'sam',
    token: 't',
    expiresAt: ago(-7 * DAY),
    ipAddress: null,
    userAgent: null,
    createdAt: ago(signedIn),
    updatedAt: ago(renewed),
  } satisfies SessionData,
});
/** One who is here and whose session is left as it is. */
const settled = sam(3 * DAY, 60);

function asked(held: string | null, said: string | null) {
  return {
    cookies: {
      get: (name: string) =>
        ({ [COOKIES.SESSION_NAME]: held, [COOKIES.WHO_NAME]: said })[name] ??
        undefined,
      serialize: (name: string, value: string, options: object) =>
        `${name}=${value}; ${JSON.stringify(options)}`,
      delete: vi.fn(),
    },
    platform: { env: { ENVIRONMENT: 'production' } },
    request: new Request('https://films.revelations.studio/', {
      headers: { host: 'films.revelations.studio' },
    }),
  } as unknown as RequestEvent;
}

/** What the answer sets, by name. */
function brought(
  as: Partial<{
    here: WhoIsHere;
    held: string | null;
    said: string | null;
    cache: string | null;
    own: string;
  }> = {}
) {
  // Spread, and not defaults: `here: undefined` is an answer of its own.
  const { here, held, said, cache, own } = {
    here: sam(),
    held: 'token.signature',
    said: 'sam',
    cache: CACHE_PRESETS.private,
    own: null,
    ...as,
  };
  const response = new Response('');
  if (cache) response.headers.set('cache-control', cache);
  if (own) response.headers.append('set-cookie', own);
  bringCookies(asked(held, said), here, response, NOW);
  return Object.fromEntries(
    response.headers.getSetCookie().map((cookie) => {
      const [, name, value, rest] =
        /^([^=]+)=([^;]*); (.*)$/.exec(cookie) ?? [];
      return [
        name,
        rest?.startsWith('{') ? { value, ...JSON.parse(rest) } : value,
      ];
    })
  );
}
const SESSION = COOKIES.SESSION_NAME;
const WHO = COOKIES.WHO_NAME;

describe('the session’s cookie follows a renewed session', () => {
  it('for as long again, on every space, still closed to our pages', () => {
    expect(brought()[SESSION]).toEqual({
      value: 'token.signature',
      maxAge: COOKIES.SESSION_MAX_AGE,
      domain: '.revelations.studio',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
    });
  });

  it.each([
    ['private', CACHE_PRESETS.private],
    ['never stored', CACHE_PRESETS.fresh],
  ])('on an answer that is %s', (_what, cache) => {
    expect(brought({ cache })).toHaveProperty([SESSION]);
  });

  it.each([
    ['anybody may keep', CACHE_PRESETS.public],
    ['anybody may keep, and must ask about', CACHE_PRESETS['per-viewer']],
    ['is kept for an hour', CACHE_PRESETS.static],
    ['says nothing of it', null],
  ])('never on one that %s', (_what, cache) => {
    expect(brought({ cache })).not.toHaveProperty([SESSION]);
  });

  it('not when it was renewed before, nor when they have only signed in', () => {
    for (const here of [sam(3 * DAY, 6), sam(1, 1), sam(0, 0)]) {
      expect(brought({ here })).toEqual({});
    }
  });

  it('a few minutes later still, for a visit that was lost', () => {
    expect(brought({ here: sam(3 * DAY, 4) })).toHaveProperty([SESSION]);
  });
});

describe('who is here is said to our pages', () => {
  it('where it is missing, or another’s, and they may read it', () => {
    for (const said of [null, 'priya']) {
      expect(brought({ here: settled, said })).toEqual({
        [WHO]: expect.objectContaining({
          value: 'sam',
          httpOnly: false,
          maxAge: COOKIES.SESSION_MAX_AGE,
          domain: '.revelations.studio',
        }),
      });
    }
  });

  it('once, and again when their session is renewed', () => {
    expect(brought({ here: settled })).toEqual({});
    expect(brought()).toHaveProperty([WHO]);
  });

  it('is taken back when nobody is here, and only then', () => {
    expect(brought({ here: null, held: null })).toEqual({
      [WHO]: expect.objectContaining({ value: '', maxAge: 0 }),
    });
    expect(brought({ here: null, held: null, said: null })).toEqual({});
    // The auth worker was not heard: that is no "nobody".
    expect(brought({ here: undefined })).toEqual({});
  });

  it('never on an answer that others may be given', () => {
    for (const cache of [
      CACHE_PRESETS.public,
      CACHE_PRESETS.static,
      CACHE_PRESETS['per-viewer'],
    ]) {
      expect(brought({ here: settled, said: null, cache })).toEqual({});
      expect(brought({ here: null, cache })).toEqual({});
    }
  });
});

describe('signing out', () => {
  it('is left as the answer says it: nothing is brought over it', () => {
    for (const name of [SESSION, WHO]) {
      const own = `${name}=; Max-Age=0; Path=/`;
      expect(brought({ own, said: null })).toEqual({ [name]: '' });
    }
    expect(brought({ own: 'theme=dark; Path=/' })).toHaveProperty([SESSION]);
  });

  it('takes both, from every space', () => {
    const event = asked('token.signature', 'sam');
    takeCookies(event);
    const from = { path: '/', domain: '.revelations.studio', secure: true };
    expect(vi.mocked(event.cookies.delete).mock.calls).toEqual([
      [SESSION, from],
      [WHO, from],
    ]);
  });

  it('takes them on plain http too, where a browser hears no `Secure`', () => {
    const event = {
      ...asked('token.signature', 'sam'),
      platform: { env: { ENVIRONMENT: 'development' } },
      request: new Request('http://films.lvh.me:3000/', {
        headers: { host: 'films.lvh.me:3000' },
      }),
    } as unknown as RequestEvent;
    takeCookies(event);
    for (const [, from] of vi.mocked(event.cookies.delete).mock.calls) {
      expect(from).toMatchObject({ domain: '.lvh.me', secure: false });
    }
    expect(event.cookies.delete).toHaveBeenCalledTimes(2);
  });
});

it('a visit renews a session before it runs out', () => {
  // At the same length it is due as the session ends, and never comes.
  expect(COOKIES.SESSION_RENEW_AGE).toBeLessThan(COOKIES.SESSION_MAX_AGE);
});
