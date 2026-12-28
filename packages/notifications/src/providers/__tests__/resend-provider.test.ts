import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ResendProvider } from '../resend-provider';
import type { SendFailureKind } from '../types';

const send = vi.hoisted(() => vi.fn());
vi.mock('resend', () => ({
  Resend: class {
    emails = { send };
  },
}));

const MESSAGE = {
  to: 'ada@example.com',
  toName: 'Ada',
  subject: 'A new password',
  html: '<p>Here</p>',
  text: 'Here',
};
const FROM = { email: 'noreply@revelations.studio', name: 'MARROW' };

describe('ResendProvider', () => {
  const provider = new ResendProvider('re_test');

  beforeEach(() => {
    send.mockReset();
  });

  it("gives Resend this email's key, so a repeat arrives once", async () => {
    send.mockResolvedValue({ data: { id: 'r1' }, error: null });

    const result = await provider.send(MESSAGE, FROM, 'log-row-1');

    expect(result).toEqual({ success: true, messageId: 'r1' });
    expect(send).toHaveBeenCalledExactlyOnceWith(
      {
        from: 'MARROW <noreply@revelations.studio>',
        to: 'Ada <ada@example.com>',
        subject: 'A new password',
        html: '<p>Here</p>',
        text: 'Here',
      },
      { idempotencyKey: 'log-row-1' }
    );
  });

  it('passes the headers on', async () => {
    send.mockResolvedValue({ data: { id: 'r1' }, error: null });
    const headers = { 'X-Entity-Ref-ID': 'log-row-1' };

    await provider.send({ ...MESSAGE, headers }, FROM, 'log-row-1');

    expect(send.mock.calls[0]?.[0]).toMatchObject({ headers });
  });

  it.each<[string, SendFailureKind]>([
    ['rate_limit_exceeded', 'busy'],
    ['daily_quota_exceeded', 'service'],
    ['invalid_api_key', 'service'],
    ['validation_error', 'message'],
    ['application_error', 'outage'],
    ['internal_server_error', 'outage'],
    ['invalid_idempotent_request', 'unclear'],
    ['a_new_name', 'outage'],
  ])('reads %s as "%s"', async (name, kind) => {
    send.mockResolvedValue({ data: null, error: { name, message: 'No' } });
    const result = await provider.send(MESSAGE, FROM, 'k');
    expect(result).toEqual({
      success: false,
      error: `${name}: No`,
      failure: { kind, code: name },
    });
  });

  it('keeps the address out of the words we log', async () => {
    send.mockResolvedValue({
      data: null,
      error: {
        name: 'validation_error',
        message: 'Invalid `to`: ada@example.com',
      },
    });
    const result = await provider.send(MESSAGE, FROM, 'k');
    expect(result.error).toBe('validation_error: Invalid `to`: [address]');
  });
});
