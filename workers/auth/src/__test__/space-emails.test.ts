/**
 * The emails somebody asks for on a space's own page name that space, which is
 * what puts its name, logo and colours on them (@codex/notifications), when it
 * is one we vouch for. For every other space they are ours.
 */
import type { Database } from '@codex/database';
import { workerFetch } from '@codex/security';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  sendPasswordChangedEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from '../email';
import { spaceAskedFrom } from '../emailed-links';
import type { AuthBindings } from '../types';

vi.mock('@codex/security', () => ({
  workerFetch: vi.fn(async () => new Response('{}')),
}));
vi.mock('@codex/worker-utils', () => ({ sendEmailToWorker: vi.fn() }));

const PLATFORM = 'https://revelations.studio';
const VOUCHED = 'https://of-blood-and-bones.revelations.studio';
const STRANGER = 'https://still-water.revelations.studio';
const SPACE = `${VOUCHED}/verify-email`;
const env = {
  WORKER_SHARED_SECRET: 's',
  WEB_APP_URL: PLATFORM,
  ENVIRONMENT: 'production',
} as unknown as AuthBindings;
const user = { name: 'Sam', email: 'sam@example.com' };
const from = (address: string) => ({ 'X-Joined-From': address });
const limit = vi.fn();
const select = vi.fn(() => ({ from: () => ({ where: () => ({ limit }) }) }));
const db = { select } as unknown as Database;

const sends = {
  'email-verification': (headers: Record<string, string>) =>
    sendVerificationEmail(
      env,
      db,
      user,
      't',
      new Request(PLATFORM, { headers })
    ),
  'password-reset': (headers: Record<string, string>) =>
    sendPasswordResetEmail(
      env,
      db,
      user,
      't',
      new Request(PLATFORM, { headers })
    ),
  'password-changed': (headers: Record<string, string>) =>
    sendPasswordChangedEmail(env, db, user, new Headers(headers)),
};
const sent = () => {
  const [, init] = vi.mocked(workerFetch).mock.lastCall ?? [];
  return JSON.parse(String(init?.body));
};

beforeEach(() => {
  vi.clearAllMocks();
  limit.mockResolvedValue([{ id: 'the-space' }]);
});

describe.each(Object.entries(sends))('%s', (templateName, send) => {
  it('names the space it was asked for from', async () => {
    await send(from(SPACE));
    expect(sent()).toMatchObject({ templateName, organizationId: 'the-space' });
  });

  it('is ours from any other space, real as it is, and still leads back to it', async () => {
    await send(from(`${STRANGER}/verify-email`));
    expect(sent()).toMatchObject({ templateName, organizationId: null });
    const { verificationUrl, resetUrl } = sent().data;
    const link = verificationUrl ?? resetUrl;
    if (link) expect(new URL(link).origin).toBe(STRANGER);
    else expect(templateName).toBe('password-changed');
  });

  it('is ours from the platform, and from no space we know', async () => {
    await send(from(`${PLATFORM}/verify-email`));
    expect(sent().organizationId).toBeNull();
    await send({});
    expect(sent().organizationId).toBeNull();
    expect(select).not.toHaveBeenCalled();
    limit.mockResolvedValue([]);
    await send(from(SPACE));
    expect(sent().organizationId).toBeNull();
  });

  it('still goes when the space cannot be read', async () => {
    limit.mockRejectedValue(new Error('down'));
    await send(from(SPACE));
    expect(sent()).toMatchObject({ templateName, organizationId: null });
  });
});

describe('spaceAskedFrom', () => {
  it.each([
    [SPACE, 'of-blood-and-bones'],
    [STRANGER, 'still-water'],
    ['https://creators.revelations.studio/sam', null],
    ['https://www.revelations.studio/', null],
    [PLATFORM, null],
    ['https://still-water.example.com/', null],
    ['http://still-water.revelations.studio/', null],
    ['nonsense', null],
  ])('%s: %s', (address, slug) => {
    expect(spaceAskedFrom(PLATFORM, new Headers(from(address)))).toBe(slug);
  });
});
