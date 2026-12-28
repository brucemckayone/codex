/**
 * A name's longest length at the door people join by, through the real
 * BetterAuth and database, and the name each account email greets.
 */
import { env } from 'cloudflare:test';
import { createDbClient, eq, ilike, schema } from '@codex/database';
import { workerFetch } from '@codex/security';
import { sendEmailToWorker } from '@codex/worker-utils';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuthInstance } from '../auth-config';
import {
  sendPasswordChangedEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
  sendWelcomeEmail,
} from '../email';
import { nameToGreet } from '../names';
import type { AuthBindings } from '../types';

vi.mock('@codex/security', async (original) => ({
  ...(await original<typeof import('@codex/security')>()),
  workerFetch: vi.fn(async () => new Response('{}')),
}));
vi.mock('@codex/worker-utils', async (original) => ({
  ...(await original<typeof import('@codex/worker-utils')>()),
  sendEmailToWorker: vi.fn(),
}));
// Each sign up hashes a password, which is slow on purpose.
vi.setConfig({ testTimeout: 60_000 });

const bindings = env as unknown as AuthBindings;
const db = createDbClient(bindings);
const run = crypto.randomUUID();
const later: Promise<unknown>[] = [];
const executionCtx = {
  waitUntil: (promise: Promise<unknown>) => void later.push(promise),
  passThroughOnException: () => {},
} as unknown as ExecutionContext;

/** Joins under this name, as anybody may ask the auth worker to. */
async function join(name: string, who: string) {
  const email = `name-${run}-${who}@example.test`;
  const response = await createAuthInstance({
    env: bindings,
    executionCtx,
  }).handler(
    new Request('http://lvh.me:3000/api/auth/sign-up/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://lvh.me:3000',
      },
      body: JSON.stringify({ name, email, password: 'a-password-1' }),
    })
  );
  await Promise.all(later);
  const rows = await db
    .select({ name: schema.users.name })
    .from(schema.users)
    .where(eq(schema.users.email, email));
  return { response, saved: rows.map((row) => row.name) };
}
/** The last email handed to the notifications worker. */
const mailed = () =>
  JSON.parse(String(vi.mocked(workerFetch).mock.lastCall?.[1]?.body));

beforeEach(() => void vi.clearAllMocks());
afterAll(async () => {
  await db
    .delete(schema.users)
    .where(ilike(schema.users.email, `name-${run}-%`));
});

describe('joining', () => {
  it('refuses a name of 101 characters, and nobody is made', async () => {
    const { response, saved } = await join('a'.repeat(101), 'long');
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'NAME_TOO_LONG' });
    expect(saved).toEqual([]);
    expect(workerFetch).not.toHaveBeenCalled();
  });

  it('takes one of 100, and greets by it', async () => {
    const name = 'a'.repeat(100);
    const { response, saved } = await join(name, 'longest');
    expect(response.status).toBe(200);
    expect(saved).toEqual([name]);
    expect(mailed()).toMatchObject({ toName: name, data: { userName: name } });
  });

  it('never refuses a name for what is in it: it is kept, and not greeted by', async () => {
    const { response, saved } = await join('example.com', 'address');
    expect(response.status).toBe(200);
    expect(saved).toEqual(['example.com']);
    expect(mailed().data.userName).toBe('there');
    expect(mailed()).not.toHaveProperty('toName');
  });
});

describe('nameToGreet', () => {
  it.each([
    'Sam',
    'J.R. Smith',
    'J.R.R. Tolkien',
    "Dr. O'Neil",
    'St. John',
    'Anne-Marie',
    '李小龍',
    'José',
    'Jose\u0301',
    'Μαρία',
    'Sammy Davis Jr.',
    'Bruce & Li',
    'www',
  ])('%s stays as it is', (name) => {
    expect(nameToGreet(name)).toBe(name);
  });

  it.each([
    'https://example.com',
    'Sam ftp://example',
    'www.example',
    'WWW.example',
    'sam@example.com',
    '@sam',
    'example.com',
    'Example.COM',
    'example.com/login',
    'Sam, see example.com now',
    'a.b.example.co',
    'пример.рф',
    'a'.repeat(101),
    '',
    '  ',
    null,
    undefined,
  ])('%j is "there"', (name) => {
    expect(nameToGreet(name)).toBeUndefined();
  });
});

describe('each account email', () => {
  const to = { email: 'sam@example.test' };
  const emails: [string, (name: string) => Promise<unknown>][] = [
    [
      'confirm your email',
      async (name) => {
        await sendVerificationEmail(bindings, db, { ...to, name }, 't');
        return mailed();
      },
    ],
    [
      'a new password',
      async (name) => {
        await sendPasswordResetEmail(bindings, db, { ...to, name }, 't');
        return mailed();
      },
    ],
    [
      'the password was changed',
      async (name) => {
        await sendPasswordChangedEmail(bindings, db, { ...to, name });
        return mailed();
      },
    ],
    [
      'welcome',
      async (name) => {
        await sendWelcomeEmail(bindings, db, executionCtx, { ...to, name });
        return vi.mocked(sendEmailToWorker).mock.lastCall?.[2];
      },
    ],
  ];

  it.each(emails)('%s greets by the name, or by none', async (_what, send) => {
    expect(await send('J.R. Smith')).toMatchObject({
      toName: 'J.R. Smith',
      data: { userName: 'J.R. Smith' },
    });
    const plain = (await send('example.com/login')) as {
      toName?: string;
      data: { userName: string };
    };
    expect(plain.toName).toBeUndefined();
    expect(plain.data.userName).toBe('there');
  });
});
