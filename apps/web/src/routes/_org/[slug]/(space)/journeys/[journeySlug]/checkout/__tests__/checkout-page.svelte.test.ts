/**
 * A portal's checkout, as somebody uses it: which way in is chosen and what is
 * sent for it, what each way says it will cost and how it ends, and what
 * stands in place of the button for somebody who has it already. What happens
 * when a press is refused or never gets through is `pay-form.svelte.test.ts`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import type { FakeRemoteForm } from '$tests/utils/fake-remote-form.svelte';

const { address } = vi.hoisted(() => ({
  address: new URL(
    'http://of-blood-and-bones.lvh.me:3000/journeys/deep/checkout'
  ),
}));
vi.mock('$app/state', () => ({
  page: { url: address, params: { journeySlug: 'deep' } },
}));
vi.mock('$lib/remote/journey-checkout.remote', async () => {
  const { createFakeRemoteForm } = await import(
    '$tests/utils/fake-remote-form.svelte'
  );
  return { startJourneyCheckout: createFakeRemoteForm() };
});

import type { OfferPath } from '$lib/page-builder/offer-paths';
import { startJourneyCheckout } from '$lib/remote/journey-checkout.remote';
import * as m from '$paraglide/messages';
import CheckoutPage from '../+page.svelte';

const form = startJourneyCheckout as unknown as FakeRemoteForm;

const path = (over: Partial<OfferPath> & { id: string }): OfferPath => ({
  kind: 'purchase',
  name: 'Once',
  priceLabel: '£49',
  priceCents: 4900,
  recurring: false,
  cadenceLabel: 'one-off',
  bullets: [],
  best: false,
  ...over,
});
const ONCE = path({ id: 'purchase', name: 'Yours to keep', best: true });
const MONTHLY = path({
  id: 'subscription-monthly',
  kind: 'subscription',
  name: 'By the month',
  priceLabel: '£9',
  priceCents: 900,
  recurring: true,
  cadenceLabel: 'per month',
});
const TIER = path({
  id: 'tier:t1',
  kind: 'tier',
  name: 'Marrow',
  priceLabel: '£15',
  priceCents: 1500,
  recurring: true,
  cadenceLabel: 'per month',
  who: 'All of it',
  blurb: 'Everything here, for as long as you stay.',
  bullets: ['Every portal', 'Every film'],
});

type Data = Record<string, unknown>;
const given = (over: Data = {}): Data => ({
  course: { id: 'c', slug: 'deep', title: 'Bone Deep', kicker: 'A portal' },
  offers: [ONCE, MONTHLY, TIER],
  summary: {
    kicker: 'A portal',
    title: 'Bone Deep',
    bullets: ['12 practices across 4 stages'],
  },
  headNote: 'One course. Three ways in.',
  priceNote: undefined,
  testimonial: null,
  preselectedOfferId: 'purchase',
  signedIn: true,
  enrolled: false,
  brandOverrides: null,
  ...over,
});

let component: ReturnType<typeof mount> | null = null;
const props = $state<{ data: Data }>({ data: given() });
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  form.__reset({ respond: undefined });
  address.search = '';
});

function open(over: Data = {}) {
  props.data = given(over);
  component = mount(CheckoutPage, {
    target: document.body,
    props: props as never,
  });
  flushSync();
}

const text = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const page = () => text(document.body);
const radio = (id: string) =>
  document.querySelector(`input[value="${id}"]`) as HTMLInputElement;
const button = () =>
  document.querySelector<HTMLButtonElement>('button[type="submit"]');
/** What is read out about the way they asked for. */
const told = () => text(document.querySelector('form [role="status"]'));
const chosen = () =>
  document.querySelector<HTMLInputElement>('input[name="offerId"]:checked')
    ?.value;

function choose(id: string) {
  radio(id).checked = true;
  radio(id).dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}
const press = () =>
  document
    .querySelector('form')
    ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
async function pay() {
  press();
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
}

describe('which way in', () => {
  it('is the one the address or the creator recommends, until they choose', () => {
    open({ preselectedOfferId: 'subscription-monthly' });
    expect(chosen()).toBe('subscription-monthly');
    choose('tier:t1');
    expect(chosen()).toBe('tier:t1');
  });

  it('stays theirs when the page is read again', () => {
    open();
    choose('tier:t1');
    props.data = given({ preselectedOfferId: 'subscription-monthly' });
    flushSync();
    expect(chosen()).toBe('tier:t1');
    expect(page()).toContain('Billed £15 per month for Marrow');
  });

  it('follows a new address where they have not chosen', () => {
    open();
    props.data = given({ preselectedOfferId: 'subscription-monthly' });
    flushSync();
    expect(page()).toContain('Billed £9 per month for Bone Deep');
  });

  it('gone while the page was open: one that is there is marked, said and sent, and they are told', async () => {
    open();
    choose('subscription-monthly');
    expect(told()).toBe('');
    props.data = given({ offers: [ONCE, TIER] });
    flushSync();
    expect(told()).toBe(m.checkout_way_gone());
    expect(chosen()).toBe('purchase');
    expect(page()).toContain('One payment. Bone Deep stays in your library');
    await pay();
    expect(form.submissions[0]?.offerId).toBe('purchase');
  });

  it('gone before they came back to it from signing in: the same', () => {
    address.searchParams.set('offer', 'subscription-annual');
    open();
    expect(told()).toBe(m.checkout_way_gone());
    // Another of their own choosing, and there is no more to say.
    choose('tier:t1');
    expect(told()).toBe('');
  });

  it('is not said to somebody who has it already', () => {
    address.searchParams.set('offer', 'subscription-annual');
    open({ enrolled: true });
    expect(told()).toBe('');
  });

  it('says nothing of it where the address names one that is there, or none', () => {
    open();
    expect(told()).toBe('');
    if (component) unmount(component);
    address.searchParams.set('offer', 'subscription-monthly');
    open({ preselectedOfferId: 'subscription-monthly' });
    expect(told()).toBe('');
  });

  it('says each one’s name, price and cadence, and what the creator says of it', () => {
    open();
    const ways = [...document.querySelectorAll('label')].map(text);
    expect(ways).toHaveLength(3);
    for (const [i, way] of [ONCE, MONTHLY, TIER].entries()) {
      expect(ways[i]).toContain(way.name);
      expect(ways[i]).toContain(way.priceLabel);
      expect(ways[i]).toContain(way.cadenceLabel);
    }
    expect(ways[2]).toContain('All of it');
    expect(ways[2]).toContain('Everything here, for as long as you stay.');
    expect(ways[2]).toContain('Every portal');
  });
});

describe('what it says it will cost, and how it ends', () => {
  it.each([
    ['purchase', 'One payment. Bone Deep stays in your library for good.'],
    [
      'subscription-monthly',
      'Billed £9 per month for Bone Deep. Cancel anytime from your account.',
    ],
    [
      'tier:t1',
      'Billed £15 per month for Marrow — Bone Deep plus everything else it includes. Cancel anytime from your account.',
    ],
  ])('%s', (id, line) => {
    open();
    choose(id);
    expect(page()).toContain(line);
  });

  it('says that VAT is in it, and the creator’s own note where there is one', () => {
    open({ priceNote: 'Write to me within a week and I give it back.' });
    expect(page()).toContain('VAT included');
    expect(page()).toContain('Write to me within a week and I give it back.');
  });
});

describe('the button', () => {
  it('sends the portal and the way in, and nothing else', async () => {
    open();
    choose('subscription-monthly');
    await pay();
    // `id` is the form's own key, which Kit adds and the server's schema
    // drops: which portal it is comes from the slug alone.
    expect(form.submissions).toEqual([
      { journeySlug: 'deep', offerId: 'subscription-monthly', id: 'c' },
    ]);
  });

  it('says so before it leads somebody away to sign in', () => {
    open({ signedIn: false });
    expect(text(button())).toContain('Sign in to continue');
    if (component) unmount(component);
    open();
    expect(text(button())).toContain('Continue');
    expect(text(button())).not.toContain('Sign in');
  });

  it('waits, and cannot be pressed again, while one is out', async () => {
    open();
    press();
    flushSync();
    expect(button()?.disabled).toBe(true);
    expect(text(button())).toContain('Taking you to checkout…');
    await new Promise((resolve) => setTimeout(resolve, 0));
    flushSync();
    expect(button()?.disabled).toBe(false);
  });
});

describe('from one portal’s checkout to another’s', () => {
  const OTHER = { id: 'd', slug: 'other', title: 'Out of the dark' };
  /** The page is kept, and given the next portal. */
  function goOn(over: Data = {}) {
    props.data = given({ course: OTHER, ...over });
    flushSync();
  }

  it('what they chose there does not beat what this address asks for', () => {
    open();
    choose('tier:t1');
    goOn({ preselectedOfferId: 'subscription-monthly' });
    expect(chosen()).toBe('subscription-monthly');
    expect(page()).toContain('Billed £9 per month for Out of the dark');
  });

  it('a refusal stays with the portal it was about', async () => {
    form.__reset({
      respond: () => ({
        result: {
          success: false,
          error: 'That way in is no longer available.',
        },
      }),
    });
    open();
    await pay();
    expect(page()).toContain('That way in is no longer available.');
    goOn();
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });

  it('and so does a press that never got through', async () => {
    form.__reset({
      respond: () => {
        throw new Error('Failed to fetch');
      },
    });
    open();
    await pay();
    expect(document.querySelector('[role="alert"]')).not.toBeNull();
    goOn();
    expect(document.querySelector('[role="alert"]')).toBeNull();
    // It can be pressed, and sends the portal that is on the screen.
    expect(button()?.disabled).toBe(false);
  });
});

describe('nothing to pay for', () => {
  it('somebody who has it is led in, with no button to pay', () => {
    open({ enrolled: true });
    expect(button()).toBeNull();
    const enter = [...document.querySelectorAll('form a')].find((a) =>
      a.getAttribute('href')?.endsWith('/journeys/deep/dashboard')
    );
    expect(text(enter)).toContain('Enter the journey');
    expect(page()).toContain('You already have access to Bone Deep.');
  });

  it('a portal that is not on sale says so, and leads back to it', () => {
    open({ offers: [], preselectedOfferId: null });
    expect(document.querySelector('form')).toBeNull();
    expect(page()).toContain("isn't open for enrolment just now");
    expect(
      [...document.querySelectorAll('a')].some((a) =>
        a.getAttribute('href')?.endsWith('/journeys/deep')
      )
    ).toBe(true);
  });
});

describe('a payment being looked into', () => {
  it.each([
    ['purchase_dispute', m.access_paused_dispute_purchase()],
    ['subscription_dispute', m.access_paused_dispute_subscription()],
  ])('says so, with the way to support, and no way in: %s', (disputeHold, line) => {
    // Even if a way in were given to it.
    open({ disputeHold, headNote: undefined });
    expect(page()).toContain(line);
    expect(
      document.querySelector('a[href^="mailto:"]')?.textContent?.trim()
    ).toBe(m.access_contact_support());
    expect(document.querySelector('form')).toBeNull();
    expect(document.querySelector('input[type="radio"]')).toBeNull();
    expect(button()).toBeNull();
    expect(page()).not.toContain('£');
  });
});

describe('beside the ways in', () => {
  it('counts what is in it, and leaves the list out when there is nothing to count', () => {
    open();
    expect(page()).toContain('12 practices across 4 stages');
    if (component) unmount(component);
    open({
      summary: { kicker: 'A portal', title: 'Bone Deep', bullets: [] },
    });
    expect(document.querySelector('aside ul')).toBeNull();
  });

  it('has somebody’s words, with their name', () => {
    open({
      testimonial: {
        quote: 'I came back to myself.',
        authorName: 'Priya',
        authorContext: 'in her second year',
      },
    });
    expect(text(document.querySelector('figure'))).toBe(
      '“I came back to myself.” — Priya, in her second year'
    );
  });
});
