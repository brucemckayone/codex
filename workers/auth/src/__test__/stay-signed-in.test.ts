/**
 * Somebody who keeps coming stays signed in (Codex-tcyer), through the real
 * BetterAuth, database and KV. Both of its lengths were one day once: a renewal
 * was due as the session ran out, so it never came, and everybody was signed
 * out a day after signing in.
 */
import { env } from 'cloudflare:test';
import { COOKIES } from '@codex/constants';
import { createDbClient, eq, schema } from '@codex/database';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

vi.mock('@codex/security', async (original) => ({
  ...(await original<typeof import('@codex/security')>()),
  workerFetch: vi.fn(async () => new Response('{}')),
}));
vi.mock('@codex/worker-utils', async (original) => ({
  ...(await original<typeof import('@codex/worker-utils')>()),
  sendEmailToWorker: vi.fn(),
}));

import { createAuthInstance } from '../auth-config';
import { renewSessionCopy } from '../session-copies';
import type { AuthBindings } from '../types';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const bindings = env as unknown as AuthBindings;
const db = createDbClient(bindings);
const email = `stays-${crypto.randomUUID()}@example.test`;
const PASSWORD = 'a-password-1';
const LIFE = COOKIES.SESSION_MAX_AGE * 1000;
const HOUR = 3_600_000;

async function ask(path: string, body?: object, cookie?: string) {
  const later: Promise<unknown>[] = [];
  const auth = createAuthInstance({
    env: bindings,
    executionCtx: {
      waitUntil: (promise: Promise<unknown>) => void later.push(promise),
      passThroughOnException: () => {},
    } as unknown as ExecutionContext,
  });
  const answer = await auth.handler(
    new Request(`http://lvh.me:3000/api/auth${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { Cookie: cookie } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
  );
  await Promise.all(later);
  return answer;
}

/** What the browser holds: `<token>.<signature>`. */
let held = '';
const token = () => decodeURIComponent(held).split('.')[0] ?? '';
/** The session, in both places it is kept, as it is `left` before it runs out. */
async function runsOutIn(left: number) {
  const expiresAt = new Date(Date.now() + left);
  await db
    .update(schema.sessions)
    .set({ expiresAt })
    .where(eq(schema.sessions.token, token()));
  const kept = await bindings.AUTH_SESSION_KV.get(token());
  const copy = JSON.parse(kept ?? '{}');
  await bindings.AUTH_SESSION_KV.put(
    token(),
    JSON.stringify({ ...copy, session: { ...copy.session, expiresAt } })
  );
}
/** A visit, as the web app's server asks for it. */
async function visit() {
  const answer = await ask(
    '/get-session',
    undefined,
    `better-auth.session_token=${held}`
  );
  const now = (await answer.json()) as {
    user: { email: string };
    session: { expiresAt: string; createdAt: string; updatedAt: string };
  } | null;
  return {
    who: now?.user.email ?? null,
    left: now ? Date.parse(now.session.expiresAt) - Date.now() : 0,
    session: now?.session,
  };
}
const row = () =>
  db.query.sessions.findFirst({ where: eq(schema.sessions.token, token()) });

beforeAll(async () => {
  await ask('/sign-up/email', { name: 'Sam', email, password: PASSWORD });
  await db
    .update(schema.users)
    .set({ emailVerified: true })
    .where(eq(schema.users.email, email));
});
beforeEach(async () => {
  const answer = await ask('/sign-in/email', { email, password: PASSWORD });
  held =
    /session_token=([^;]+)/.exec(answer.headers.get('set-cookie') ?? '')?.[1] ??
    '';
  expect(held).not.toBe('');
});
afterAll(async () => {
  await db.delete(schema.users).where(eq(schema.users.email, email));
});

describe('somebody who comes', () => {
  it('is signed in for the whole of it, and not for a day', async () => {
    const { who, left } = await visit();
    expect(who).toBe(email);
    expect(left).toBeGreaterThan(LIFE - HOUR);
    await runsOutIn(LIFE - COOKIES.SESSION_RENEW_AGE * 1000 + HOUR);
    // Not a day old yet: it is left as it is.
    expect((await visit()).left).toBeLessThan(
      LIFE - COOKIES.SESSION_RENEW_AGE * 1000 + 2 * HOUR
    );
  });

  it.each([
    ['the day after', LIFE - COOKIES.SESSION_RENEW_AGE * 1000 - 1000],
    ['in its last hour', HOUR],
  ])('%s has it for as long again, wherever it is kept', async (_when, left) => {
    await runsOutIn(left);
    const now = await visit();
    expect(now.who).toBe(email);
    expect(now.left).toBeGreaterThan(LIFE - HOUR);
    // The web app sees by these that it was renewed.
    expect(Date.now() - Date.parse(now.session?.updatedAt ?? '')).toBeLessThan(
      60_000
    );
    const inDatabase = (await row())?.expiresAt.getTime() ?? 0;
    expect(inDatabase - Date.now()).toBeGreaterThan(LIFE - HOUR);
    const copy = JSON.parse(
      (await bindings.AUTH_SESSION_KV.get(token())) ?? '{}'
    );
    expect(Date.parse(copy.session.expiresAt)).toBe(inDatabase);
  });

  it('who had only a day of it from before is renewed too', async () => {
    await runsOutIn(HOUR * 20);
    expect((await visit()).left).toBeGreaterThan(LIFE - HOUR);
  });

  it('after it has run out is nobody', async () => {
    await runsOutIn(-1000);
    expect((await visit()).who).toBeNull();
    expect((await visit()).who).toBeNull();
  });
});

describe('a renewal goes by the rows', () => {
  const copy = async () =>
    JSON.parse((await bindings.AUTH_SESSION_KV.get(token())) ?? 'null');
  const person = (values: Partial<typeof schema.users.$inferInsert>) =>
    db.update(schema.users).set(values).where(eq(schema.users.email, email));

  it('and says who somebody is today, not who they were at signing in', async () => {
    const before = await copy();
    expect(before.user.role).toBe('customer');
    await person({ role: 'creator', name: 'Sam now' });
    await runsOutIn(HOUR);
    await visit();

    const now = await copy();
    expect(now.user).toMatchObject({ role: 'creator', name: 'Sam now', email });
    expect(now.session.token).toBe(token());
    // The same fields as before: nothing else of theirs is in it.
    expect(Object.keys(now.user).sort()).toEqual(
      Object.keys(before.user).sort()
    );
    expect(Object.keys(now.session).sort()).toEqual(
      Object.keys(before.session).sort()
    );
    expect((await visit()).who).toBe(email);
  });

  it('and ends the session of an account that is gone', async () => {
    await person({ deletedAt: new Date() });
    try {
      await runsOutIn(HOUR);
      await visit();
      expect(await copy()).toBeNull();
      expect(await row()).toBeUndefined();
      expect((await visit()).who).toBeNull();
    } finally {
      await person({ deletedAt: null });
    }
  });

  it('and ends one that was ended before, though its copy was left behind', async () => {
    await runsOutIn(HOUR);
    await db.delete(schema.sessions).where(eq(schema.sessions.token, token()));
    expect((await visit()).who).toBeNull();
    expect(await copy()).toBeNull();
    expect((await visit()).who).toBeNull();
  });

  it('and leaves no copy that it could not check', async () => {
    const gone: string[] = [];
    await renewSessionCopy(
      {
        query: {
          sessions: { findFirst: () => Promise.reject(new Error('no line')) },
        },
      } as unknown as typeof db,
      {
        get: async () => null,
        set: async () => {},
        delete: async (key) => void gone.push(key),
      },
      'a-token'
    );
    expect(gone).toEqual(['a-token']);
  });
});
