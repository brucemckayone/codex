import { describe, expect, it, vi } from 'vitest';
import { CloudflareProvider } from '../cloudflare-provider';
import type { SendFailureKind } from '../types';

const MESSAGE = {
  to: 'ada@example.com',
  toName: 'Ada',
  subject: 'A new password',
  html: '<p>Here</p>',
  text: 'Here',
};
const FROM = { email: 'noreply@revelations.studio', name: 'MARROW' };

/** A refusal as Cloudflare throws it: an Error with a `code`. */
function coded(code: string, words = 'Refused') {
  return Object.assign(new Error(words), { code });
}

function refusing(error: unknown) {
  return new CloudflareProvider({ send: vi.fn().mockRejectedValue(error) });
}

describe('CloudflareProvider', () => {
  it('sends the call Cloudflare documents, and gives back its number', async () => {
    const send = vi.fn().mockResolvedValue({ messageId: '<abc@x>' });

    const result = await new CloudflareProvider({ send }).send(MESSAGE, FROM);

    expect(result).toEqual({ success: true, messageId: '<abc@x>' });
    expect(send).toHaveBeenCalledExactlyOnceWith({
      to: { email: 'ada@example.com', name: 'Ada' },
      from: { email: 'noreply@revelations.studio', name: 'MARROW' },
      subject: 'A new password',
      html: '<p>Here</p>',
      text: 'Here',
    });
  });

  it('passes the headers on', async () => {
    const send = vi.fn().mockResolvedValue({ messageId: '1' });
    const headers = { 'X-Entity-Ref-ID': 'log-row-1' };

    await new CloudflareProvider({ send }).send({ ...MESSAGE, headers }, FROM);

    expect(send.mock.calls[0]?.[0]).toMatchObject({ headers });
  });

  it.each([
    ['none', undefined],
    ['an empty one', ''],
    ['only spaces', '  '],
  ])('gives an address alone when the name is %s', async (_, toName) => {
    const send = vi.fn().mockResolvedValue({ messageId: '1' });

    await new CloudflareProvider({ send }).send(
      { ...MESSAGE, toName },
      { email: FROM.email }
    );

    expect(send.mock.calls[0]?.[0]).toMatchObject({
      to: 'ada@example.com',
      from: 'noreply@revelations.studio',
    });
  });

  it('keeps an odd name whole, on one line, without quotes of ours', async () => {
    const send = vi.fn().mockResolvedValue({ messageId: '1' });

    await new CloudflareProvider({ send }).send(
      { ...MESSAGE, toName: 'Zoë "Zo", the\nFirst 🌿' },
      FROM
    );

    expect(send.mock.calls[0]?.[0].to).toEqual({
      email: 'ada@example.com',
      name: 'Zoë "Zo", the First 🌿',
    });
  });

  // The table in docs/notifications/sending.md.
  it.each<[string, SendFailureKind]>([
    ['E_DAILY_LIMIT_EXCEEDED', 'service'],
    ['E_SENDER_DOMAIN_NOT_AVAILABLE', 'service'],
    ['E_SENDER_DOMAIN_NOT_CONFIGURED', 'service'],
    ['E_EMAIL_SENDING_NOT_READY', 'service'],
    ['E_ACCOUNT_SUSPENDED', 'service'],
    ['E_RECIPIENT_PLAN_RESTRICTED', 'service'],
    ['E_SENDER_NOT_VERIFIED', 'service'],
    ['E_RECIPIENT_NOT_ALLOWED', 'service'],
    ['E_RATE_LIMIT_EXCEEDED', 'busy'],
    ['E_VALIDATION_ERROR', 'message'],
    ['E_FIELD_MISSING', 'message'],
    ['E_CONTENT_TOO_LARGE', 'message'],
    ['E_HEADER_NOT_ALLOWED', 'message'],
    ['E_RECIPIENT_SUPPRESSED', 'address'],
    ['E_DELIVERY_FAILED', 'address'],
    ['E_INTERNAL_SERVER_ERROR', 'outage'],
    ['E_SOMETHING_NEW', 'unclear'],
  ])('reads %s as "%s"', async (code, kind) => {
    const byField = await refusing(coded(code)).send(MESSAGE, FROM);
    // The same, when only the words came through.
    const byWords = await refusing(new Error(`${code}: no`)).send(
      MESSAGE,
      FROM
    );

    expect(byField).toMatchObject({ success: false, failure: { kind, code } });
    expect(byWords).toMatchObject({ success: false, failure: { kind, code } });
  });

  it('reads a wrong call, a TypeError without a code, as our own mistake', async () => {
    const result = await refusing(new TypeError('Incorrect type')).send(
      MESSAGE,
      FROM
    );
    expect(result.failure).toEqual({ kind: 'message', code: 'TypeError' });
  });

  it.each([
    ['an error without a code', new Error('Network connection lost.')],
    ['a code of another kind', coded('ECONNRESET')],
    ['something that is no error', 'gone'],
  ])('reads %s as unclear', async (_, error) => {
    const result = await refusing(error).send(MESSAGE, FROM);
    expect(result.failure?.kind).toBe('unclear');
  });

  it('stops waiting when no answer comes, and calls that unclear', async () => {
    const silent = new CloudflareProvider(
      { send: () => new Promise(() => {}) },
      5
    );
    const result = await silent.send(MESSAGE, FROM);
    expect(result).toMatchObject({
      success: false,
      failure: { kind: 'unclear', code: 'no_code' },
    });
  });

  it('counts an email as sent when it was taken without a number', async () => {
    // Read as a refusal, this would send the same email through the reserve.
    const send = vi.fn().mockResolvedValue(undefined);
    const result = await new CloudflareProvider({ send }).send(MESSAGE, FROM);
    expect(result).toEqual({ success: true, messageId: undefined });
  });

  it('says so when the worker has no such binding', async () => {
    const result = await new CloudflareProvider(undefined).send(MESSAGE, FROM);
    expect(result.failure).toEqual({ kind: 'service', code: 'no_binding' });
  });

  it('keeps the address out of the words we log', async () => {
    const result = await refusing(
      coded(
        'E_RECIPIENT_SUPPRESSED',
        'Recipient <ada@example.com> is suppressed'
      )
    ).send(MESSAGE, FROM);
    expect(result.error).toBe(
      'E_RECIPIENT_SUPPRESSED: Recipient <[address]> is suppressed'
    );
  });
});
