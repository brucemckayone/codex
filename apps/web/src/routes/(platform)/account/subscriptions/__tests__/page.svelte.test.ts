/**
 * Account → Subscriptions: a plan paused by a payment dispute (Codex-2hxff.60,
 * mockup C1).
 *
 * An open chargeback on one of its invoices pauses the plan's access and
 * billing, and `/subscriptions/mine` sends it with `disputedAt` set. The card
 * then says so: a warning badge, one line of notice, the price line, and
 * Cancel. Change Plan, Reactivate and Update payment are hidden until the bank
 * settles it. A plan with no dispute is unchanged.
 *
 * Mounts the real `+page.svelte`; `$app/*`, the remote modules (they import
 * `$app/server`) and the collections barrel are mocked.
 */

import { afterEach, describe, expect, test, vi } from 'vitest';
import type { UserOrgSubscription } from '$lib/types';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/navigation', () => ({
  invalidate: vi.fn(),
  invalidateAll: vi.fn(),
}));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return new URL('https://revelations.studio/account/subscriptions');
    },
  },
}));
vi.mock('$lib/remote/subscription.remote', () => ({
  cancelSubscription: vi.fn(),
  reactivateSubscription: vi.fn(),
  resumeSubscription: vi.fn(),
}));
vi.mock('$lib/remote/account.remote', () => ({ openBillingPortal: vi.fn() }));
vi.mock('$lib/collections', () => ({ invalidateCollection: vi.fn() }));

import { tick } from 'svelte';
import { invalidate } from '$app/navigation';
import { cancelSubscription } from '$lib/remote/subscription.remote';
import SubscriptionsPage from '../+page.svelte';

const DISPUTED_AT = '2026-10-20T09:00:00.000Z';

function makeSub(
  slug: string,
  overrides: Partial<UserOrgSubscription> = {}
): UserOrgSubscription {
  return {
    id: `sub-${slug}`,
    organizationId: `org-${slug}`,
    status: 'active',
    cancelAtPeriodEnd: false,
    currentPeriodEnd: '2026-11-14T00:00:00.000Z',
    amountCents: 999,
    billingInterval: 'month',
    disputedAt: null,
    tier: { id: `tier-${slug}`, name: 'Members' },
    organization: {
      id: `org-${slug}`,
      name: slug === 'alpha' ? 'Studio Alpha' : 'Northside Yoga',
      slug,
      logoUrl: null,
    },
    ...overrides,
  } as UserOrgSubscription;
}

let component: ReturnType<typeof mount> | null = null;

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

function mountPage(subscriptions: UserOrgSubscription[]) {
  component = mount(SubscriptionsPage, {
    target: document.body,
    props: {
      data: {
        subscriptions,
        loadError: false,
        courseSubscriptions: [],
        courseLoadError: false,
      },
    } as never,
  });
  flushSync();
}

function cardFor(slug: string): HTMLElement {
  const card = document.querySelector<HTMLElement>(
    `[data-testid="subscription-card"][data-org-slug="${slug}"]`
  );
  if (!card) throw new Error(`no card for ${slug}`);
  return card;
}

const within = (card: HTMLElement, testId: string) =>
  card.querySelector(`[data-testid="${testId}"]`);
const clean = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

describe('a subscription paused by a payment dispute', () => {
  test('shows the dispute badge, the notice and Cancel, and no Change Plan', () => {
    mountPage([makeSub('alpha', { disputedAt: DISPUTED_AT })]);
    const card = cardFor('alpha');

    const badge = within(card, 'subscription-status-badge');
    expect(clean(badge)).toBe(m.access_paused_dispute_label());
    expect(badge?.getAttribute('data-variant')).toBe('warning');

    const notice = within(card, 'subscription-dispute-notice');
    expect(clean(notice)).toBe(m.access_paused_dispute_subscription());
    expect(notice?.getAttribute('data-variant')).toBe('warning');

    expect(within(card, 'subscription-cancel-button')).not.toBeNull();
    expect(within(card, 'subscription-change-tier-button')).toBeNull();
    // The price line stays.
    expect(clean(card)).toContain('£9.99');
  });

  test('a disputed plan that was already cancelling offers no Reactivate', () => {
    mountPage([
      makeSub('alpha', {
        status: 'cancelling',
        cancelAtPeriodEnd: true,
        disputedAt: DISPUTED_AT,
      }),
    ]);
    const card = cardFor('alpha');

    expect(clean(within(card, 'subscription-status-badge'))).toBe(
      m.access_paused_dispute_label()
    );
    expect(within(card, 'subscription-reactivate-button')).toBeNull();
    expect(within(card, 'subscription-change-tier-button')).toBeNull();
    expect(card.querySelector('.cancelling-message')).toBeNull();
  });

  test('a disputed plan that was past due offers no payment update', () => {
    mountPage([
      makeSub('alpha', { status: 'past_due', disputedAt: DISPUTED_AT }),
    ]);
    const card = cardFor('alpha');

    expect(clean(card)).not.toContain(m.subscription_past_due_message());
    expect(clean(card)).not.toContain(m.subscription_update_payment());
    expect(within(card, 'subscription-dispute-notice')).not.toBeNull();
  });

  test('a plan with no dispute, beside it, is unchanged', () => {
    mountPage([
      makeSub('alpha', { disputedAt: DISPUTED_AT }),
      makeSub('north'),
    ]);
    const card = cardFor('north');

    const badge = within(card, 'subscription-status-badge');
    expect(clean(badge)).toBe(m.subscription_status_active());
    expect(badge?.getAttribute('data-variant')).toBe('success');
    expect(within(card, 'subscription-dispute-notice')).toBeNull();
    expect(within(card, 'subscription-change-tier-button')).not.toBeNull();
    expect(within(card, 'subscription-cancel-button')).not.toBeNull();
  });
});

describe('a subscription with a payment due', () => {
  test('Cancel says that it ends now, and it is never shown as ending later', async () => {
    vi.mocked(cancelSubscription).mockReturnValueOnce(
      new Promise(() => {}) as never
    );
    const sub = makeSub('alpha', { status: 'past_due' });
    mountPage([sub]);
    within(cardFor('alpha'), 'subscription-cancel-button')?.dispatchEvent(
      new MouseEvent('click', { bubbles: true })
    );
    await tick();
    flushSync();

    const of = (testId: string) =>
      document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    expect(clean(of('cancel-dialog-due-note'))).toBe(
      m.subscription_cancel_due_note()
    );
    const confirm = of('cancel-dialog-confirm-button');
    expect(clean(confirm)).toBe('End it now');
    confirm?.click();
    flushSync();
    expect(sub.status).toBe('past_due');
  });
});

describe('a paused subscription', () => {
  const paused = () => makeSub('alpha', { status: 'paused' });
  const dialog = (testId: string) =>
    document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  test('says so, gives no date, and can be resumed or cancelled', () => {
    mountPage([paused()]);
    const card = cardFor('alpha');

    expect(clean(within(card, 'subscription-status-badge'))).toBe('Paused');
    expect(clean(card)).toContain(m.subscription_paused_message());
    // Pausing ended the paid period: there is none to name.
    expect(card.querySelector('.subscription-period')).toBeNull();
    expect(within(card, 'subscription-resume-button')).not.toBeNull();
    expect(within(card, 'subscription-cancel-button')).not.toBeNull();
  });

  test('Cancel says that it ends now, and it is never shown as ending later', async () => {
    let answer = (_: unknown) => {};
    vi.mocked(cancelSubscription).mockReturnValueOnce(
      new Promise((done) => {
        answer = done;
      }) as never
    );
    const sub = paused();
    mountPage([sub]);
    within(cardFor('alpha'), 'subscription-cancel-button')?.dispatchEvent(
      new MouseEvent('click', { bubbles: true })
    );
    await tick();
    flushSync();

    expect(clean(dialog('cancel-dialog-paused-note'))).toBe(
      m.subscription_cancel_paused_note()
    );
    const confirm = dialog('cancel-dialog-confirm-button');
    expect(clean(confirm)).toBe('End it now');
    confirm?.click();
    flushSync();

    expect(cancelSubscription).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'org-alpha' })
    );
    // While it is being asked, too.
    expect(sub.status).toBe('paused');
    answer({ success: true, data: null });
    await vi.waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith('account:subscriptions')
    );
  });

  test('a running one is still cancelled at the end of its period', async () => {
    mountPage([makeSub('alpha')]);
    within(cardFor('alpha'), 'subscription-cancel-button')?.dispatchEvent(
      new MouseEvent('click', { bubbles: true })
    );
    await tick();
    flushSync();

    expect(dialog('cancel-dialog-paused-note')).toBeNull();
    expect(clean(dialog('cancel-dialog-confirm-button'))).toBe(
      m.subscription_cancel_confirm()
    );
  });
});
