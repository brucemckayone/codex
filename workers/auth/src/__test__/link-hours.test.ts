/**
 * An emailed link works for as long as its email says. The confirmation email
 * said 24 hours while the link stopped after one, because nothing gave
 * BetterAuth the 24. So this reads both ends of each: the words handed to the
 * notifications worker, and the time in the link BetterAuth made. Real
 * database.
 */
import { env } from 'cloudflare:test';
import { createDbClient, eq, schema } from '@codex/database';
import { afterAll, describe, expect, it, vi } from 'vitest';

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

// Each sign up and sign in hashes a password, which is slow on purpose.
vi.setConfig({ testTimeout: 60_000 });

const bindings = env as unknown as AuthBindings;
const db = createDbClient(bindings);
const email = `hours-${crypto.randomUUID()}@example.test`;

async function ask(path: string, body: object): Promise<void> {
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
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://lvh.me:3000',
      },
      body: JSON.stringify(body),
    })
  );
  expect(response.status).toBe(200);
  await Promise.all(later);
}
const emailOf = (templateName: string) => {
  const found = sent.emails.find((e) => e.templateName === templateName);
  if (!found) throw new Error(`no ${templateName} email was sent`);
  return found.data;
};

afterAll(async () => {
  await db.delete(schema.users).where(eq(schema.users.email, email));
});

describe('a link works for as long as its email says', () => {
  it('confirm your email', async () => {
    await ask('/sign-up/email', {
      name: 'Sam',
      email,
      password: 'a-password-1',
    });
    const { verificationUrl, expiryHours } = emailOf('email-verification');
    const token =
      new URL(verificationUrl ?? '').searchParams.get('token') ?? '';
    const { iat, exp } = JSON.parse(atob(token.split('.')[1] ?? ''));
    expect((exp - iat) / 3600).toBe(Number(expiryHours));
  });

  it('a new password', async () => {
    const asked = Date.now();
    await ask('/request-password-reset', { email });
    const { resetUrl, expiryHours } = emailOf('password-reset');
    // Its words say "after {{expiryHours}} hour": another number needs others
    // (seed-email-templates.ts, and a migration for the row production has).
    expect(expiryHours).toBe('1');
    const token = new URL(resetUrl ?? '').searchParams.get('token');
    const [kept] = await db
      .select({ expiresAt: schema.verification.expiresAt })
      .from(schema.verification)
      .where(eq(schema.verification.identifier, `reset-password:${token}`));
    if (!kept) throw new Error('the link was not kept');
    // Within a minute: the time it took to make it.
    const hours = (kept.expiresAt.getTime() - asked) / 3_600_000;
    expect(Math.abs(hours - Number(expiryHours))).toBeLessThan(1 / 60);
    await db
      .delete(schema.verification)
      .where(eq(schema.verification.identifier, `reset-password:${token}`));
  });
});
