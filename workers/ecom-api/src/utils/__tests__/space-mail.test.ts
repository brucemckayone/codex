import type { WebhookEmailPayload } from '@codex/subscription';
import type Stripe from 'stripe';
import { describe, expect, it, vi } from 'vitest';
import { mailOf, spaceOfPayment } from '../space-mail';

const email: WebhookEmailPayload = {
  to: 'sam@example.com',
  templateName: 'subscription-created',
  category: 'transactional',
  data: { userName: 'Sam' },
};

describe('mailOf', () => {
  it('names the space of a membership, and of a portal', () => {
    expect(mailOf({ orgId: 'a', email })).toEqual({
      ...email,
      organizationId: 'a',
    });
    expect(mailOf({ organizationId: 'b', email })?.organizationId).toBe('b');
  });

  it('names none for a course of no space', () => {
    expect(mailOf({ organizationId: '', email })?.organizationId).toBeNull();
  });

  it('is nothing where there is no email', () => {
    expect(mailOf(undefined)).toBeUndefined();
    expect(mailOf({ orgId: 'a' })).toBeUndefined();
  });
});

describe('spaceOfPayment', () => {
  const charge = (payment_intent: unknown) =>
    ({ id: 'ch_1', payment_intent }) as Stripe.Charge;

  it('asks by the charge and its payment, whichever way Stripe gives it', async () => {
    const read = vi.fn().mockResolvedValue('the-space');
    const service = { spaceOfPayment: read };
    for (const paid of ['pi_1', { id: 'pi_1' }]) {
      expect(await spaceOfPayment(service, charge(paid), undefined)).toBe(
        'the-space'
      );
      expect(read).toHaveBeenLastCalledWith('ch_1', 'pi_1');
    }
    await spaceOfPayment(service, charge(null), undefined);
    expect(read).toHaveBeenLastCalledWith('ch_1', null);
  });

  it('never loses the email: a failed read is a warning', async () => {
    const warn = vi.fn();
    const service = {
      spaceOfPayment: vi.fn().mockRejectedValue(new Error('down')),
    };
    expect(
      await spaceOfPayment(service, charge('pi_1'), { warn } as never)
    ).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.any(String), {
      chargeId: 'ch_1',
      error: 'down',
    });
  });
});
