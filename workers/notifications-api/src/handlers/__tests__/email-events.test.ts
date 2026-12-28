/**
 * The queue's side: which messages are read, which are given up, and which are
 * asked for again. What an event does to our log is in `email-log.test.ts`,
 * against a real database.
 */
import { env } from 'cloudflare:test';
import type { Bindings } from '@codex/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { handleEmailEvents } from '../email-events';

/** An event as Cloudflare's page shows it, with fields we do not read. */
const bounced = {
  type: 'cf.email.sending.message.bounced',
  source: { type: 'email.sending', zoneId: 'z', domain: 'example.com' },
  payload: {
    eventId: 'e1',
    messageId: '0101018f7d0c4d9a-msg-bounced',
    sender: 'noreply@example.com',
    recipient: 'user@example.net',
    subject: 'Your receipt',
    terminal: true,
    delivery: {
      status: 'bounced',
      provider: 'external_smtp',
      deliveryTimeMs: 2143,
      smtpStatusCode: '550',
      smtpEnhancedStatusCode: '5.1.1',
      smtpResponse: '550 5.1.1 User unknown',
    },
    bounce: {
      type: 'hard',
      classification: 'permanent_failure',
      reason: '550 5.1.1 User unknown',
    },
  },
  metadata: {
    accountId: 'a',
    eventSubscriptionId: 's',
    eventSchemaVersion: 1,
    eventTimestamp: '2026-06-01T02:48:57.132Z',
  },
};

const message = (id: string, body: unknown) => ({
  id,
  body,
  ack: vi.fn(),
  retry: vi.fn(),
});

async function handle(
  messages: ReturnType<typeof message>[],
  note = vi.fn().mockResolvedValue('marked')
) {
  await handleEmailEvents(
    { messages } as unknown as MessageBatch<unknown>,
    env as unknown as Bindings,
    { note }
  );
  return note;
}

describe('handleEmailEvents', () => {
  it('notes an event, and tells the queue it is done', async () => {
    const one = message('m1', bounced);

    const note = await handle([one]);

    expect(note).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        type: 'cf.email.sending.message.bounced',
        metadata: { eventTimestamp: new Date('2026-06-01T02:48:57.132Z') },
      })
    );
    expect(one.ack).toHaveBeenCalledTimes(1);
    expect(one.retry).not.toHaveBeenCalled();
  });

  it.each([
    ['good news', { ...bounced, type: 'cf.email.sending.message.delivered' }],
    ['another shape', { hello: 'there' }],
    ['nothing', null],
  ])('gives up %s: asking again would bring the same', async (_, body) => {
    const one = message('m1', body);

    const note = await handle([one]);

    expect(note).not.toHaveBeenCalled();
    expect(one.ack).toHaveBeenCalledTimes(1);
    expect(one.retry).not.toHaveBeenCalled();
  });

  it('asks again for the one that failed, and still does the next', async () => {
    const [first, second] = [message('m1', bounced), message('m2', bounced)];

    await handle(
      [first, second],
      vi
        .fn()
        .mockRejectedValueOnce(new Error('database away'))
        .mockResolvedValueOnce('marked')
    );

    expect(first.retry).toHaveBeenCalledTimes(1);
    expect(first.ack).not.toHaveBeenCalled();
    expect(second.ack).toHaveBeenCalledTimes(1);
  });

  it('never logs who the email was for', async () => {
    const logs = (['log', 'info', 'warn', 'error'] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {})
    );

    await handle(
      [message('m1', { ...bounced, metadata: {} }), message('m2', bounced)],
      vi.fn().mockRejectedValue(new Error('away'))
    );

    const said = JSON.stringify(logs.flatMap(({ mock }) => mock.calls));
    for (const log of logs) log.mockRestore();
    expect(said).toContain('metadata.eventTimestamp');
    expect(said).not.toContain('user@example.net');
  });
});
