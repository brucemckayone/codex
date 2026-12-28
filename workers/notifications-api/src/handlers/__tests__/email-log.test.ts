/**
 * What our log says of an email, from the send to the news that comes later.
 *
 * The real registry, services and database: the worker's settings choose the
 * mail service, the send writes the row, and Cloudflare's events are matched
 * to it by queries. Stood in for are the two services themselves: the `EMAIL`
 * binding, and Resend's address on the internet. No email is sent.
 */
import { env } from 'cloudflare:test';
import {
  and,
  createDbClient,
  emailLogShowsSent,
  eq,
  inArray,
} from '@codex/database';
import { emailAuditLogs, emailTemplates, users } from '@codex/database/schema';
import { EmailOutcomeService } from '@codex/notifications';
import type { Bindings } from '@codex/shared-types';
import {
  type CloudflareEmailEvent,
  cloudflareEmailEventSchema,
} from '@codex/validation';
import { createServiceRegistry } from '@codex/worker-utils';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const db = createDbClient(env as unknown as Bindings);
const tag = crypto.randomUUID().replaceAll('-', '').slice(0, 12);
const creatorId = `emaillog${tag}`;
const templateName = `email-log-${tag}`;
const recipients: string[] = [];

/** An address of its own for each test, so no other row can fit. */
function somebody(): string {
  const to = `reader-${crypto.randomUUID().slice(0, 8)}-${tag}@example.test`;
  recipients.push(to);
  return to;
}

const rowsTo = (to: string) =>
  db.select().from(emailAuditLogs).where(eq(emailAuditLogs.recipientEmail, to));

beforeAll(async () => {
  await db.insert(users).values({
    id: creatorId,
    name: 'Email Log',
    email: `${creatorId}@example.test`,
  });
  await db.insert(emailTemplates).values({
    name: templateName,
    scope: 'creator',
    creatorId,
    createdBy: creatorId,
    subject: 'A new password',
    htmlBody: '<p>Here</p>',
    textBody: 'Here',
  });
});

afterAll(async () => {
  if (recipients.length > 0) {
    await db
      .delete(emailAuditLogs)
      .where(inArray(emailAuditLogs.recipientEmail, recipients));
  }
  await db
    .delete(emailTemplates)
    .where(eq(emailTemplates.creatorId, creatorId));
  await db.delete(users).where(eq(users.id, creatorId));
});

describe('a send, and what the log keeps of it', () => {
  const toResend = vi.fn();

  afterEach(() => {
    vi.restoreAllMocks();
    toResend.mockReset();
  });

  /** Sends as the worker does, with these settings. */
  async function send(to: string, settings: Partial<Bindings>) {
    // The database is asked over fetch too, so only Resend is stood in for.
    const internet = globalThis.fetch;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!url.startsWith('https://api.resend.com/')) {
        return internet(input, init);
      }
      const { headers } = JSON.parse(String(init?.body));
      toResend(
        new Headers(init?.headers).get('Idempotency-Key'),
        headers['X-Entity-Ref-ID']
      );
      return Response.json({ id: 'resend-1' });
    });
    const { registry, cleanup } = await createServiceRegistry({
      ...(env as unknown as Bindings),
      USE_MOCK_EMAIL: 'false',
      MAILHOG_URL: undefined,
      RESEND_API_KEY: 're_not_a_key',
      ...settings,
    });
    try {
      return await registry.notifications.sendEmail({
        to,
        templateName,
        creatorId,
        data: {},
      });
    } finally {
      await cleanup();
    }
  }

  it('goes through Cloudflare for an address it is tried with', async () => {
    const to = somebody();
    const cloudflare = vi.fn().mockResolvedValue({ messageId: '<c-1@x>' });

    await send(to, {
      EMAIL: { send: cloudflare },
      EMAIL_SERVICE: 'resend',
      EMAIL_TRY_CLOUDFLARE: to,
    });

    expect(cloudflare).toHaveBeenCalledTimes(1);
    expect(toResend).not.toHaveBeenCalled();
    expect(await rowsTo(to)).toMatchObject([
      { status: 'success', service: 'cloudflare', messageId: '<c-1@x>' },
    ]);
  });

  it('goes through Resend for everybody else', async () => {
    const to = somebody();
    const cloudflare = vi.fn();

    await send(to, {
      EMAIL: { send: cloudflare },
      EMAIL_SERVICE: 'resend',
      EMAIL_TRY_CLOUDFLARE: 'other@example.test',
    });

    expect(cloudflare).not.toHaveBeenCalled();
    expect(await rowsTo(to)).toMatchObject([
      { status: 'success', service: 'resend', messageId: 'resend-1' },
    ]);
  });

  it("goes through Resend, once and under the row's own key, past the daily limit", async () => {
    const to = somebody();

    await send(to, {
      EMAIL: {
        send: vi.fn().mockRejectedValue(
          Object.assign(new Error('Daily limit exceeded'), {
            code: 'E_DAILY_LIMIT_EXCEEDED',
          })
        ),
      },
      EMAIL_SERVICE: 'cloudflare',
    });

    const rows = await rowsTo(to);
    expect(rows).toMatchObject([{ status: 'success', service: 'resend' }]);
    expect(toResend.mock.calls).toEqual([[rows[0]?.id, rows[0]?.id]]);
  });

  it('gives the same letter, asked for twice, an id of its own each time', async () => {
    const to = somebody();

    await send(to, { EMAIL_SERVICE: 'resend' });
    await send(to, { EMAIL_SERVICE: 'resend' });

    const ownIds = toResend.mock.calls.map(([, ownId]) => ownId);
    expect(new Set(ownIds).size).toBe(2);
    const rows = await rowsTo(to);
    expect(ownIds.sort()).toEqual(rows.map(({ id }) => id).sort());
  });

  it('is not shown as sent when the address is blocked', async () => {
    const to = somebody();

    await expect(
      send(to, {
        EMAIL: {
          send: vi
            .fn()
            .mockRejectedValue(new Error('E_RECIPIENT_SUPPRESSED: blocked')),
        },
        EMAIL_SERVICE: 'cloudflare',
      })
    ).rejects.toThrow('Email provider reported failure');

    expect(toResend).not.toHaveBeenCalled();
    expect(await rowsTo(to)).toMatchObject([
      { status: 'failed', service: 'cloudflare' },
    ]);
  });
});

describe('news of an email after it was taken', () => {
  const outcomes = new EmailOutcomeService({ db, environment: 'test' });
  const AT = new Date('2026-12-28T12:00:00.000Z');
  const hoursEarlier = (hours: number) =>
    new Date(AT.getTime() - hours * 60 * 60 * 1000);

  async function logged(
    to: string,
    row: Partial<typeof emailAuditLogs.$inferInsert> = {}
  ): Promise<string> {
    const [made] = await db
      .insert(emailAuditLogs)
      .values({
        templateName,
        recipientEmail: to,
        status: 'success',
        service: 'cloudflare',
        messageId: `<${crypto.randomUUID()}@x>`,
        createdAt: hoursEarlier(1),
        ...row,
      })
      .returning({ id: emailAuditLogs.id });
    if (!made) throw new Error('log row not inserted');
    return made.id;
  }

  const bounce = (recipient: string, messageId = 'unknown-number') =>
    cloudflareEmailEventSchema.parse({
      type: 'cf.email.sending.message.bounced',
      payload: {
        messageId,
        recipient,
        delivery: { smtpStatusCode: '550', smtpEnhancedStatusCode: '5.1.1' },
        bounce: { type: 'hard', classification: 'permanent_failure' },
      },
      metadata: { eventTimestamp: AT.toISOString() },
    });

  const statuses = async (to: string) =>
    (await rowsTo(to)).map(({ status }) => status).sort();

  it('marks the row with that number, and says why in codes', async () => {
    const to = somebody();
    const number = crypto.randomUUID();
    await logged(to);
    const id = await logged(to, { messageId: `<${number}@x>` });

    expect(await outcomes.note(bounce(to, `${number}@x`))).toBe('marked');

    const rows = await rowsTo(to);
    expect(rows.find((row) => row.id === id)).toMatchObject({
      status: 'failed',
      error: 'Not delivered: bounced hard permanent_failure 550 5.1.1',
    });
    expect(await statuses(to)).toEqual(['failed', 'success']);
  });

  it('no longer counts as told, by the rule the money notices use', async () => {
    const to = somebody();
    const id = await logged(to);
    const shownSent = () =>
      db
        .select({ id: emailAuditLogs.id })
        .from(emailAuditLogs)
        .where(and(eq(emailAuditLogs.id, id), emailLogShowsSent(AT)));
    expect(await shownSent()).toHaveLength(1);

    await outcomes.note(bounce(to));

    expect(await shownSent()).toHaveLength(0);
  });

  it('finds the row by address and time when the number is not ours', async () => {
    const to = somebody();
    await logged(to);
    expect(await outcomes.note(bounce(to.toUpperCase()))).toBe('marked');
    expect(await statuses(to)).toEqual(['failed']);
  });

  it('marks nothing when two of our emails fit', async () => {
    const to = somebody();
    await logged(to, { createdAt: hoursEarlier(1) });
    await logged(to, { createdAt: hoursEarlier(2) });
    expect(await outcomes.note(bounce(to))).toBe('no_row');
    expect(await statuses(to)).toEqual(['success', 'success']);
  });

  it('told twice, does not take the next email to the same address for it', async () => {
    const to = somebody();
    await logged(to);
    expect(await outcomes.note(bounce(to))).toBe('marked');
    expect(await outcomes.note(bounce(to))).toBe('already_failed');

    await logged(to, { createdAt: hoursEarlier(0.5) });
    expect(await outcomes.note(bounce(to))).toBe('no_row');
    expect(await statuses(to)).toEqual(['failed', 'success']);
  });

  it.each([
    ['one that Resend sent', { service: 'resend' }],
    ['one from before there were two services', { service: null }],
    ['one from four days earlier', { createdAt: hoursEarlier(96) }],
    ['one made after the news', { createdAt: hoursEarlier(-1) }],
  ])('leaves alone %s', async (_, row) => {
    const to = somebody();
    await logged(to, row);
    expect(await outcomes.note(bounce(to))).toBe('no_row');
    expect(await statuses(to)).toEqual(['success']);
  });

  it('keeps an email its reader called spam as sent: they have it', async () => {
    const to = somebody();
    await logged(to);
    const complaint: CloudflareEmailEvent = {
      ...bounce(to),
      type: 'cf.email.sending.message.complained',
    };
    expect(await outcomes.note(complaint)).toBe('complaint');
    expect(await statuses(to)).toEqual(['success']);
  });
});
