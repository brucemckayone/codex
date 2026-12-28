/**
 * A forgotten password, the whole way: asked for, the email's link, a new one
 * set, and signing in with it. Through the real BetterAuth, with exactly what
 * the web app's server sends (`forgotPasswordForm` and `resetPasswordForm` in
 * apps/web `lib/remote/auth.remote.ts`; its own test holds that end). Real
 * database.
 *
 * And every device signed in before it is signed out: each old cookie is asked
 * about through both checks our workers make (`createSessionMiddleware`, which
 * every `procedure()` runs, and `requireAuth`). Each believes the copy of a
 * session in KV before it looks at the database.
 */
import { env } from 'cloudflare:test';
import { COOKIES } from '@codex/constants';
import { createDbClient, eq, schema } from '@codex/database';
import { requireAuth } from '@codex/security';
import { createSessionMiddleware } from '@codex/worker-utils';
import { Hono } from 'hono';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const sent = vi.hoisted(() => ({
  emails: [] as { templateName: string; data: Record<string, string> }[],
}));
vi.mock('@codex/security', async (original) => ({
  ...(await original<typeof import('@codex/security')>()),
  workerFetch: vi.fn(async (_url: string, init: { body: string }) => {
    sent.emails.push(JSON.parse(init.body));
    return new Response('{}');
  }),
}));
vi.mock('@codex/worker-utils', async (original) => ({
  ...(await original<typeof import('@codex/worker-utils')>()),
  sendEmailToWorker: vi.fn(),
}));

import { createAuthInstance } from '../auth-config';
import type { AuthBindings } from '../types';

// Each sign up, sign in and new password hashes one, which is slow on purpose.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const bindings = env as unknown as AuthBindings;
const db = createDbClient(bindings);
const email = `forgot-${crypto.randomUUID()}@example.test`;
const FIRST = 'a-password-1';
const PLATFORM = 'http://lvh.me:3000';
const SPACE = 'http://marrow.lvh.me:3000';
let userId = '';

/** The auth worker's bindings, where a test gives it others. */
let given = bindings;
/** Ask the auth worker, as the web app's server does. */
async function ask(
  path: string,
  body?: object,
  more: Record<string, string> = {}
) {
  const later: Promise<unknown>[] = [];
  const auth = createAuthInstance({
    env: given,
    executionCtx: {
      waitUntil: (promise: Promise<unknown>) => void later.push(promise),
      passThroughOnException: () => {},
    } as unknown as ExecutionContext,
  });
  const response = await auth.handler(
    new Request(`${PLATFORM}/api/auth${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...more,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
  );
  await Promise.all(later);
  return response;
}
const forget = (whose = email, from?: string) =>
  ask(
    '/request-password-reset',
    { email: whose },
    from === undefined ? {} : { 'X-Joined-From': from }
  );
/** The link of the last email, which must be the one for a new password. */
function link(): URL {
  const last = sent.emails.at(-1);
  if (last?.templateName !== 'password-reset') {
    throw new Error(`the last email is ${last?.templateName ?? 'none'}`);
  }
  return new URL(last.data.resetUrl ?? '');
}
const set = (token: string | null, newPassword: string) =>
  ask('/reset-password', { token, newPassword });
const signIn = (password: string) => ask('/sign-in/email', { email, password });

/** The session a device holds once it has signed in: `<token>.<signature>`. */
async function device(password: string): Promise<string> {
  const cookies = (await signIn(password)).headers.get('set-cookie') ?? '';
  const held = /session_token=([^;]+)/.exec(cookies)?.[1];
  if (!held) throw new Error('nobody was signed in');
  return held;
}
const bare = (held: string) => decodeURIComponent(held).split('.')[0] ?? '';
const kept = (held: string) => bindings.AUTH_SESSION_KV.get(bare(held));

const doors = [createSessionMiddleware({ required: true }), requireAuth()].map(
  (check) => new Hono().get('/', check as never, (c) => c.text('signed in'))
);
/** What our workers answer this device: 200 signed in, 401 not. */
async function answers(held: string): Promise<number> {
  const Cookie = `${COOKIES.SESSION_NAME}=${held}`;
  const [every, other] = await Promise.all(
    doors.map((door) => door.request('/', { headers: { Cookie } }, bindings))
  );
  expect(other?.status).toBe(every?.status);
  return every?.status ?? 0;
}
/** Whom the auth worker says this device is, as the web app asks it. */
const whoIs = async (held: string) => {
  const answer = await ask('/get-session', undefined, {
    Cookie: `better-auth.session_token=${held}`,
  });
  const session = (await answer.json()) as { user: { email: string } } | null;
  return session?.user.email ?? null;
};

beforeAll(async () => {
  await ask('/sign-up/email', { name: 'Sam', email, password: FIRST });
  const [person] = await db
    .update(schema.users)
    .set({ emailVerified: true })
    .where(eq(schema.users.email, email))
    .returning({ id: schema.users.id });
  userId = person?.id ?? '';
});
beforeEach(() => {
  given = bindings;
  sent.emails.length = 0;
});
afterAll(async () => {
  await db.delete(schema.users).where(eq(schema.users.email, email));
});

describe('a forgotten password', () => {
  it('has a link that opens our own page, with nothing in it but the token', async () => {
    expect((await forget()).status).toBe(200);
    expect(link().origin).toBe(PLATFORM);
    expect(link().pathname).toBe('/reset-password');
    expect([...link().searchParams.keys()]).toEqual(['token']);
  });

  it('has a link that opens on the space it was asked for on', async () => {
    await forget(email, `${SPACE}/reset-password`);
    expect(link().origin).toBe(SPACE);
    expect(link().pathname).toBe('/reset-password');
    expect([...link().searchParams.keys()]).toEqual(['token']);
  });

  // Every address that must not be used is in `emailed-links.test.ts`.
  it('and never on another site, though it is still sent', async () => {
    const asked = await forget(
      email,
      'https://elsewhere.example/reset-password'
    );
    expect(asked.status).toBe(200);
    expect(link().origin).toBe(PLATFORM);
  });

  it('is set by the link, once; the new one signs in and the old one does not', async () => {
    await forget();
    const token = link().searchParams.get('token');
    expect((await set(token, 'a-password-2')).status).toBe(200);
    expect((await signIn('a-password-2')).status).toBe(200);
    expect((await signIn(FIRST)).status).toBe(401);

    expect((await set(token, 'a-password-3')).status).toBe(400);
    expect((await set('nonsense', 'a-password-3')).status).toBe(400);
    expect((await signIn('a-password-2')).status).toBe(200);
  });

  it('says the same to somebody with no account, and sends nothing', async () => {
    const from = `${SPACE}/reset-password`;
    const known = await forget(email, from);
    sent.emails.length = 0;
    const nobody = `nobody-${crypto.randomUUID()}@example.test`;
    const unknown = await forget(nobody, from);
    expect(unknown.status).toBe(known.status);
    expect(await unknown.json()).toEqual(await known.json());
    expect(sent.emails).toEqual([]);
  });
});

describe('a password changed on the You page', () => {
  /** As the page's server asks it, from a device that is signed in. */
  async function change(held: string, to: string, signOutOthers: boolean) {
    const answer = await ask(
      '/change-password',
      {
        currentPassword: CURRENT,
        newPassword: to,
        revokeOtherSessions: signOutOthers,
      },
      { Cookie: `better-auth.session_token=${held}`, Origin: PLATFORM }
    );
    expect(answer.status).toBe(200);
    const cookies = answer.headers.get('set-cookie') ?? '';
    return /session_token=([^;]+)/.exec(cookies)?.[1];
  }
  const CURRENT = 'a-password-14';
  beforeEach(async () => {
    await forget();
    await set(link().searchParams.get('token'), CURRENT);
  });

  it('signs the other devices out when that is asked, and keeps this one in', async () => {
    const other = await device(CURRENT);
    const here = await device(CURRENT);
    expect(await answers(other)).toBe(200);

    const kept = await change(here, 'a-password-15', true);

    expect(await answers(other)).toBe(401);
    expect(await whoIs(other)).toBeNull();
    // This browser goes on, with the session it was given for the old one.
    expect(await answers(kept ?? '')).toBe(200);
    expect((await signIn(CURRENT)).status).toBe(401);
  });

  it('leaves the other devices in when it is not', async () => {
    const other = await device(CURRENT);
    const here = await device(CURRENT);

    await change(here, 'a-password-16', false);

    expect(await answers(other)).toBe(200);
    expect(await answers(here)).toBe(200);
  });
});

describe('a new password signs every device out', () => {
  /** Set `password` from a device that is not signed in. */
  async function reset(password: string) {
    await forget();
    const done = await set(link().searchParams.get('token'), password);
    expect(done.status).toBe(200);
  }

  it('that was signed in before it, and none after', async () => {
    await reset('a-password-4');
    const devices = [
      await device('a-password-4'),
      await device('a-password-4'),
    ];
    for (const held of devices) {
      // Both really are signed in, and by the copy in KV.
      expect(await kept(held)).not.toBeNull();
      expect(await answers(held)).toBe(200);
      expect(await whoIs(held)).toBe(email);
    }

    await reset('a-password-5');
    for (const held of devices) {
      expect(await kept(held)).toBeNull();
      expect(await answers(held)).toBe(401);
      expect(await whoIs(held)).toBeNull();
    }
    expect(await answers(await device('a-password-5'))).toBe(200);
  });

  it('one that BetterAuth has lost count of too', async () => {
    await reset('a-password-6');
    const lost = await device('a-password-6');
    // Its list of a person's sessions is read, added to and written back, so
    // of two devices signing in at once in two places one can fall off it.
    await bindings.AUTH_SESSION_KV.delete(`active-sessions-${userId}`);
    const counted = await device('a-password-6');
    expect(await answers(lost)).toBe(200);

    await reset('a-password-7');
    expect(await answers(counted)).toBe(401);
    expect(await kept(lost)).toBeNull();
    expect(await answers(lost)).toBe(401);
  });

  it.each([
    ['/update-user', { name: 'Sam again' }],
    ['/list-sessions', undefined],
  ])('and %s is closed to it', async (path, body) => {
    await reset('a-password-10');
    // Every cookie it was given, and not only the one that names its session.
    const cookies = (await signIn('a-password-10')).headers.getSetCookie();
    const all = cookies.map((cookie) => cookie.split(';')[0]).join('; ');
    const held = /session_token=([^;]+)/.exec(all)?.[1] ?? '';
    expect(all).toContain('session_data=');
    expect(await answers(held)).toBe(200);

    await reset('a-password-11');
    const now = await device('a-password-11');
    // As a page of ours asks: without an origin it is refused for that alone.
    const answer = await ask(path, body, { Cookie: all, Origin: PLATFORM });
    expect(await kept(held)).toBeNull();
    expect(await answers(held)).toBe(401);
    expect(await answer.text()).toBe('Not Found');
    expect(answer.status).toBe(404);
    expect(await answers(now)).toBe(200);
  });

  it.each([
    ['once, and then all are out', 1],
    ['every time, and the others are out', Number.POSITIVE_INFINITY],
  ])('when KV refuses to delete one %s', async (_, times) => {
    await reset('a-password-12');
    const refused = await device('a-password-12');
    const other = await device('a-password-12');
    let left = times;
    given = {
      ...bindings,
      AUTH_SESSION_KV: new Proxy(bindings.AUTH_SESSION_KV, {
        get(kv, name) {
          if (name !== 'delete') {
            const own = Reflect.get(kv, name);
            return typeof own === 'function' ? own.bind(kv) : own;
          }
          return async (key: string) => {
            if (key === bare(refused) && left-- > 0) {
              throw new Error('KV DELETE failed: 429 Too Many Requests');
            }
            await kv.delete(key);
          };
        },
      }),
    };

    await reset('a-password-13');
    expect(await answers(other)).toBe(401);
    expect(await answers(refused)).toBe(times === 1 ? 401 : 200);
    // Whatever KV does, no row is left to sign in by.
    const rows = await db
      .select({ token: schema.sessions.token })
      .from(schema.sessions)
      .where(eq(schema.sessions.userId, userId));
    expect(rows).toEqual([]);
  });

  it('and nobody else', async () => {
    const other = `other-${email}`;
    await ask('/sign-up/email', { name: 'Kit', email: other, password: FIRST });
    await db
      .update(schema.users)
      .set({ emailVerified: true })
      .where(eq(schema.users.email, other));
    const cookies = (
      await ask('/sign-in/email', { email: other, password: FIRST })
    ).headers.get('set-cookie');
    const theirs = /session_token=([^;]+)/.exec(cookies ?? '')?.[1] ?? '';
    expect(await answers(theirs)).toBe(200);

    await reset('a-password-8');
    expect(await kept(theirs)).not.toBeNull();
    expect(await answers(theirs)).toBe(200);
    await db.delete(schema.users).where(eq(schema.users.email, other));
  });

  it('but asking for one, or a link that does not work, signs nobody out', async () => {
    await reset('a-password-9');
    const held = await device('a-password-9');
    await forget();
    expect((await set('nonsense', 'a-password-0')).status).toBe(400);
    expect(await answers(held)).toBe(200);
  });
});

describe('a password changed on the You page, with the other devices signed out', () => {
  const BEFORE = 'a-password-20';
  const AFTER = 'a-password-21';
  beforeEach(async () => {
    await forget();
    await set(link().searchParams.get('token'), BEFORE);
  });

  /** As the page's server asks it, from a device that is signed in. */
  async function change(held: string, signOutOthers: boolean) {
    const answer = await ask(
      '/change-password',
      {
        currentPassword: BEFORE,
        newPassword: AFTER,
        revokeOtherSessions: signOutOthers,
      },
      { Cookie: `better-auth.session_token=${held}`, Origin: PLATFORM }
    );
    expect(answer.status).toBe(200);
    const cookies = answer.headers.get('set-cookie') ?? '';
    return /session_token=([^;]+)/.exec(cookies)?.[1] ?? '';
  }

  /** Three devices, the first of them gone from BetterAuth's own list. */
  async function devices() {
    const lost = await device(BEFORE);
    await bindings.AUTH_SESSION_KV.delete(`active-sessions-${userId}`);
    const counted = await device(BEFORE);
    const here = await device(BEFORE);
    for (const held of [lost, counted, here]) {
      expect(await answers(held)).toBe(200);
    }
    return { lost, counted, here };
  }

  it('is every other one, also one that BetterAuth has lost count of', async () => {
    const { lost, counted, here } = await devices();

    const now = await change(here, true);

    expect(await answers(counted)).toBe(401);
    expect(await kept(lost)).toBeNull();
    expect(await answers(lost)).toBe(401);
    expect(await whoIs(lost)).toBeNull();
    // This one goes on, with the session it was given for the old one.
    expect(await answers(now)).toBe(200);
    expect(await whoIs(now)).toBe(email);
  });

  it('and they are when BetterAuth cannot read its list at all', async () => {
    const { lost, counted, here } = await devices();
    given = {
      ...bindings,
      AUTH_SESSION_KV: new Proxy(bindings.AUTH_SESSION_KV, {
        get(kv, name) {
          const own = Reflect.get(kv, name);
          if (typeof own !== 'function') return own;
          if (name !== 'get') return own.bind(kv);
          return async (key: string, ...how: unknown[]) => {
            if (key.startsWith('active-sessions-')) {
              throw new Error('KV GET failed: 500 Internal Server Error');
            }
            return own.call(kv, key, ...how);
          };
        },
      }),
    };

    const now = await change(here, true);

    for (const held of [lost, counted]) {
      expect(await answers(held)).toBe(401);
    }
    expect(await answers(now)).toBe(200);
  });

  it('and none when that is not asked', async () => {
    const { lost, counted, here } = await devices();
    await change(here, false);
    for (const held of [lost, counted, here]) {
      expect(await kept(held)).not.toBeNull();
      expect(await answers(held)).toBe(200);
    }
  });
});
