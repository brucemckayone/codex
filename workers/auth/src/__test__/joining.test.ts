/**
 * The email's link, from the real sign up, sign in and "send it again" of
 * BetterAuth to the message handed to the notifications worker; and what
 * opening it does, the first time and the second. Real database.
 */
import { env } from 'cloudflare:test';
import { createDbClient, eq, schema } from '@codex/database';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sent = vi.hoisted(() => ({
  links: [] as string[],
}));
vi.mock('@codex/security', async (original) => ({
  ...(await original<typeof import('@codex/security')>()),
  workerFetch: vi.fn(async (_url: string, init: { body: string }) => {
    const { data } = JSON.parse(init.body);
    sent.links.push(data.verificationUrl);
    return new Response('{}');
  }),
}));
vi.mock('@codex/worker-utils', async (original) => ({
  ...(await original<typeof import('@codex/worker-utils')>()),
  sendEmailToWorker: vi.fn(),
}));

import { sendEmailToWorker } from '@codex/worker-utils';
import { createAuthInstance } from '../auth-config';
import type { AuthBindings } from '../types';

// Each sign up and sign in hashes a password, which is slow on purpose.
vi.setConfig({ testTimeout: 60_000 });

const bindings = env as unknown as AuthBindings;
const db = createDbClient(bindings);
const email = `join-${crypto.randomUUID()}@example.test`;
const password = 'a-password-1';
const FROM =
  'http://marrow.lvh.me:3000/verify-email?redirect=%2Fcontent%2Fcopal';

/** Ask the auth worker, as the web app's server does. */
async function ask(path: string, body?: object, from: string | null = FROM) {
  const later: Promise<unknown>[] = [];
  const auth = createAuthInstance({
    env: bindings,
    executionCtx: {
      waitUntil: (promise: Promise<unknown>) => void later.push(promise),
      passThroughOnException: () => {},
    } as unknown as ExecutionContext,
  });
  const response = await auth.handler(
    new Request(`http://lvh.me:3000/api/auth${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://marrow.lvh.me:3000',
        ...(from === null ? {} : { 'X-Joined-From': from }),
      },
      body: body && JSON.stringify(body),
    })
  );
  await Promise.all(later);
  return response;
}
const signUp = (from?: string | null) =>
  ask('/sign-up/email', { name: 'Sam', email, password }, from);
/** The welcome emails handed over so far. */
const welcomed = () =>
  vi
    .mocked(sendEmailToWorker)
    .mock.calls.map(([, , message]) => message)
    .filter(({ templateName }) => templateName === 'welcome');
const lastLink = () => new URL(sent.links.at(-1) ?? 'nothing:sent');
const signsIn = (response: Response) =>
  /session_token=[^;]+/.test(response.headers.get('set-cookie') ?? '');

beforeEach(() => {
  vi.mocked(sendEmailToWorker).mockClear();
  sent.links.length = 0;
});
afterEach(async () => {
  await db.delete(schema.users).where(eq(schema.users.email, email));
});

describe('the link in "confirm your email"', () => {
  it('opens where they joined, however it was asked for', async () => {
    expect((await signUp()).status).toBe(200);
    expect((await ask('/sign-in/email', { email, password })).status).toBe(403);
    expect((await ask('/send-verification-email', { email })).status).toBe(200);

    expect(sent.links).toHaveLength(3);
    for (const sentLink of sent.links) {
      const link = new URL(sentLink);
      expect(link.origin).toBe('http://marrow.lvh.me:3000');
      expect(link.pathname).toBe('/verify-email');
      expect(link.searchParams.get('redirect')).toBe('/content/copal');
    }
  });

  it('opens on the platform for an address that is not ours, and they join', async () => {
    const elsewhere = await signUp('https://elsewhere.example/verify-email');
    expect(elsewhere.status).toBe(200);
    expect(lastLink().origin).toBe('http://lvh.me:3000');
    expect(lastLink().searchParams.has('redirect')).toBe(false);
  });

  it('signs in the first time it is opened, and only then', async () => {
    await signUp();
    const token = lastLink().searchParams.get('token') ?? '';
    const opened = `/verify-email?token=${encodeURIComponent(token)}`;

    const first = await ask(opened);
    expect(first.status).toBe(200);
    expect(signsIn(first)).toBe(true);
    // And is welcomed once, to the space they did it on.
    expect(welcomed().map(({ data }) => data)).toEqual([
      {
        userName: 'Sam',
        loginUrl: 'http://marrow.lvh.me:3000/login',
        exploreUrl: 'http://marrow.lvh.me:3000',
      },
    ]);
    const second = await ask(opened);
    expect(second.status).toBe(200);
    expect(signsIn(second)).toBe(false);
    expect((await ask('/verify-email?token=nonsense')).status).toBe(401);

    const signIn = await ask('/sign-in/email', { email, password });
    expect(signsIn(signIn)).toBe(true);
  });
});
