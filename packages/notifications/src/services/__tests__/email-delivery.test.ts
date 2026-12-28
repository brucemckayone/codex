import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  EmailProvider,
  SendFailureKind,
  SendResult,
} from '../../providers/types';
import { cloudflareRoute } from '../cloudflare-route';
import { EmailDelivery } from '../email-delivery';

const MESSAGE = {
  to: 'ada@example.com',
  subject: 'A new password',
  html: '<p>Here</p>',
  text: 'Here',
};
const FROM = { email: 'noreply@revelations.studio', name: 'MARROW' };
const CONTEXT = { templateName: 'password-reset', organizationId: 'none' };

const refusal = (kind: SendFailureKind, code: string = kind): SendResult => ({
  success: false,
  error: `${code}: no`,
  failure: { kind, code },
});
const taken = (messageId: string): SendResult => ({ success: true, messageId });

describe('EmailDelivery', () => {
  const send = { cloudflare: vi.fn(), resend: vi.fn() };
  const provider = (name: 'cloudflare' | 'resend'): EmailProvider => ({
    name,
    send: send[name],
  });
  const obs = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const wait = vi.fn(async (_ms: number) => {});

  /** Everybody through Cloudflare, with Resend behind it. */
  const both = () =>
    new EmailDelivery({
      standing: provider('resend'),
      cloudflare: { provider: provider('cloudflare'), sendsTo: () => true },
      obs,
      wait,
    });
  const deliver = (delivery = both()) =>
    delivery.deliver(MESSAGE, FROM, 'log-row-1', CONTEXT);

  beforeEach(() => {
    vi.resetAllMocks();
    send.resend.mockResolvedValue(taken('r1'));
  });

  it('sends once, through Cloudflare, when Cloudflare takes it', async () => {
    send.cloudflare.mockResolvedValue(taken('c1'));

    expect(await deliver()).toEqual({
      result: taken('c1'),
      service: 'cloudflare',
    });
    expect(send.cloudflare).toHaveBeenCalledTimes(1);
    expect(send.resend).not.toHaveBeenCalled();
    expect(obs.error).not.toHaveBeenCalled();
  });

  // Tries at Cloudflare, then whether Resend is asked: the table in
  // docs/notifications/sending.md.
  it.each<[SendFailureKind, number, boolean]>([
    ['service', 1, true],
    ['message', 1, true],
    ['busy', 3, true],
    ['outage', 3, true],
    ['address', 1, false],
    ['unclear', 1, false],
  ])('after "%s": %i at Cloudflare, Resend %s', async (kind, tries, reserve) => {
    send.cloudflare.mockResolvedValue(refusal(kind));

    const { result, service } = await deliver();

    expect(send.cloudflare).toHaveBeenCalledTimes(tries);
    expect(send.resend).toHaveBeenCalledTimes(reserve ? 1 : 0);
    expect(service).toBe(reserve ? 'resend' : 'cloudflare');
    expect(result.success).toBe(reserve);
    // Each use of the reserve is seen, and so is each email that went nowhere.
    expect(obs.error).toHaveBeenCalledExactlyOnceWith(
      reserve ? 'Email goes through the reserve' : 'Failed to send email',
      expect.objectContaining(CONTEXT)
    );
  });

  it('waits 1 s, then 2 s, and stays with Cloudflare once it takes it', async () => {
    send.cloudflare
      .mockResolvedValueOnce(refusal('outage'))
      .mockResolvedValueOnce(refusal('busy'))
      .mockResolvedValueOnce(taken('c3'));

    expect((await deliver()).result).toEqual(taken('c3'));
    expect(wait.mock.calls).toEqual([[1000], [2000]]);
    expect(send.resend).not.toHaveBeenCalled();
  });

  it('stops when a repeat ends unclear: the email may have gone', async () => {
    send.cloudflare
      .mockResolvedValueOnce(refusal('outage'))
      .mockResolvedValueOnce(refusal('unclear'));

    expect((await deliver()).result.success).toBe(false);
    expect(send.cloudflare).toHaveBeenCalledTimes(2);
    expect(send.resend).not.toHaveBeenCalled();
  });

  it('gives every try the same key', async () => {
    send.cloudflare.mockResolvedValue(refusal('service'));
    send.resend
      .mockResolvedValueOnce(refusal('busy'))
      .mockResolvedValueOnce(taken('r2'));

    await deliver();

    const keys = [...send.cloudflare.mock.calls, ...send.resend.mock.calls].map(
      ([, , key]) => key
    );
    expect(keys).toEqual(['log-row-1', 'log-row-1', 'log-row-1']);
  });

  const ownIds = () =>
    [...send.cloudflare.mock.calls, ...send.resend.mock.calls].map(
      ([message]) => message.headers['X-Entity-Ref-ID']
    );

  it('gives two emails with the same words two ids of their own', async () => {
    send.cloudflare.mockResolvedValue(taken('c1'));
    const delivery = both();

    await delivery.deliver(MESSAGE, FROM, 'log-row-1', CONTEXT);
    await delivery.deliver(MESSAGE, FROM, 'log-row-2', CONTEXT);

    expect(ownIds()).toEqual(['log-row-1', 'log-row-2']);
  });

  it('keeps that id at every try, and at the reserve', async () => {
    send.cloudflare.mockResolvedValue(refusal('busy'));

    await deliver();

    expect(send.cloudflare).toHaveBeenCalledTimes(3);
    expect(send.resend).toHaveBeenCalledTimes(1);
    expect(new Set(ownIds())).toEqual(new Set(['log-row-1']));
  });

  it('says what both answered when the reserve refuses too', async () => {
    send.cloudflare.mockResolvedValue(
      refusal('service', 'E_DAILY_LIMIT_EXCEEDED')
    );
    send.resend.mockResolvedValue(refusal('message', 'validation_error'));

    const { result, service } = await deliver();

    expect(service).toBe('resend');
    expect(result).toMatchObject({
      success: false,
      error:
        'cloudflare: E_DAILY_LIMIT_EXCEEDED: no; resend: validation_error: no',
    });
    expect(obs.error).toHaveBeenLastCalledWith(
      'Failed to send email',
      expect.objectContaining({
        services: 'cloudflare, resend',
        codes: 'E_DAILY_LIMIT_EXCEEDED, validation_error',
      })
    );
  });

  it('logs service, code, kind and try for each refusal, and no address', async () => {
    send.cloudflare.mockResolvedValue(
      refusal('address', 'E_RECIPIENT_SUPPRESSED')
    );

    await deliver();

    expect(obs.warn).toHaveBeenCalledExactlyOnceWith('Email refused', {
      ...CONTEXT,
      service: 'cloudflare',
      code: 'E_RECIPIENT_SUPPRESSED',
      kind: 'address',
      attempt: 1,
      again: false,
      reason: 'E_RECIPIENT_SUPPRESSED: no',
    });
    const logged = JSON.stringify(
      [obs.info, obs.warn, obs.error].map(({ mock }) => mock.calls)
    );
    expect(logged).not.toContain('ada@example.com');
  });

  it('has no reserve behind Resend itself', async () => {
    send.resend.mockResolvedValue(refusal('service'));
    const alone = new EmailDelivery({
      standing: provider('resend'),
      obs,
      wait,
    });

    expect((await deliver(alone)).result.success).toBe(false);
    expect(send.resend).toHaveBeenCalledTimes(1);
  });

  it('a daily limit reached halfway: every email goes once, none is lost', async () => {
    const LIMIT = 3;
    let sent = 0;
    send.cloudflare.mockImplementation(async () =>
      sent < LIMIT
        ? taken(`c${++sent}`)
        : refusal('service', 'E_DAILY_LIMIT_EXCEEDED')
    );
    const delivery = both();
    const services: string[] = [];
    for (let member = 1; member <= 5; member++) {
      const { result, service } = await delivery.deliver(
        { ...MESSAGE, to: `member-${member}@example.com` },
        FROM,
        `row-${member}`,
        CONTEXT
      );
      expect(result.success).toBe(true);
      services.push(service);
    }

    expect(services).toEqual([
      'cloudflare',
      'cloudflare',
      'cloudflare',
      'resend',
      'resend',
    ]);
    expect(send.resend.mock.calls.map(([{ to }]) => to)).toEqual([
      'member-4@example.com',
      'member-5@example.com',
    ]);
  });
});

describe('cloudflareRoute: whose emails Cloudflare sends', () => {
  const tried = 'First@Example.com, second@example.org';

  it('nobody’s by default', () => {
    expect(cloudflareRoute({}).sendsTo('ada@example.com')).toBe(false);
  });

  it('only the addresses it is tried with, however they are written', () => {
    const route = cloudflareRoute({
      EMAIL_SERVICE: 'resend',
      EMAIL_TRY_CLOUDFLARE: tried,
    });
    expect(route.sendsTo('first@example.com')).toBe(true);
    expect(route.sendsTo('SECOND@example.org')).toBe(true);
    expect(route.sendsTo('second@example.org.uk')).toBe(false);
    expect(route.sendsTo('ada@example.com')).toBe(false);
    expect(route.sendsTo('')).toBe(false);
  });

  it('everybody’s once the setting says cloudflare, and only then', () => {
    expect(
      cloudflareRoute({ EMAIL_SERVICE: 'cloudflare' }).sendsTo('a@b.co')
    ).toBe(true);
    expect(
      cloudflareRoute({ EMAIL_SERVICE: 'Cloudflair' }).sendsTo('a@b.co')
    ).toBe(false);
  });
});
