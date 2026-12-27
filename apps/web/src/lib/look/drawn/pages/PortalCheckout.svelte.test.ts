/**
 * The last step into a portal, drawn: the ways in as the sales page says them,
 * and what a press sends for the one that is marked. Which one that is, and
 * what becomes of a press, is held on today's page (`checkout-page.svelte`),
 * for both draw the same module.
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
vi.mock('$app/state', () => ({ page: { url: address, params: {} } }));
vi.mock('$lib/remote/journey-checkout.remote', async () => {
  const { createFakeRemoteForm } = await import(
    '$tests/utils/fake-remote-form.svelte'
  );
  return { startJourneyCheckout: createFakeRemoteForm() };
});

import type { OfferPath } from '$lib/page-builder/offer-paths';
import { waysOf } from '$lib/portals/sales/document';
import { startJourneyCheckout } from '$lib/remote/journey-checkout.remote';
import * as m from '$paraglide/messages';
import PortalCheckout from './PortalCheckout.svelte';

const form = startJourneyCheckout as unknown as FakeRemoteForm;

const path = (over: Partial<OfferPath> & { id: string }): OfferPath => ({
  kind: 'purchase',
  name: 'Own Bone Deep',
  priceLabel: '£49',
  priceCents: 4900,
  recurring: false,
  cadenceLabel: 'one-off',
  bullets: [],
  best: false,
  ...over,
});
const tier = (id: string, name: string, cents: number) =>
  path({
    id: `tier:${id}`,
    kind: 'tier',
    name,
    priceLabel: `£${cents / 100}`,
    priceCents: cents,
    recurring: true,
    cadenceLabel: 'per month',
    tierId: id,
    billingInterval: 'monthly',
  });
const ONCE = path({ id: 'purchase', best: true });
const MARROW = tier('a', 'Marrow', 1500);
const DEEPER = tier('b', 'Deeper', 3000);

type Given = Record<string, unknown>;
const COURSE = {
  id: 'c',
  slug: 'deep',
  title: 'Bone Deep',
  practiceCount: 12,
  stageCount: 4,
  coverEngraving: {
    paper: 'https://cdn.test/p.webp',
    dark: 'https://cdn.test/d.webp',
  },
};
let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  address.search = '';
  form.__reset({ respond: undefined });
});
function open(over: Given = {}) {
  component = mount(PortalCheckout, {
    target: document.body,
    props: {
      journeySlug: 'deep',
      data: {
        course: COURSE,
        offers: [ONCE, MARROW, DEEPER],
        preselectedOfferId: 'purchase',
        testimonial: null,
        enrolled: false,
        signedIn: true,
        disputeHold: null,
        ...over,
      },
    } as never,
  });
  flushSync();
}

const text = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const page = () => text(document.body);
const labels = () => [...document.querySelectorAll('label')];
const button = () =>
  document.querySelector<HTMLButtonElement>('button[type="submit"]');
function choose(id: string) {
  const radio = document.querySelector<HTMLInputElement>(
    `input[value="${id}"]`
  );
  if (!radio) throw new Error(`no way ${id}`);
  radio.checked = true;
  radio.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}
async function pay() {
  button()?.click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
}

describe('the ways in', () => {
  it('are said as the sales page says them, in its order', () => {
    open();
    const said = waysOf([ONCE, MARROW, DEEPER], { title: 'Bone Deep' });
    expect(
      labels().map((label) => text(label.querySelector('.co-w__n')))
    ).toEqual(said.map((one) => one.name));
    for (const [i, one] of said.entries()) {
      expect(text(labels()[i])).toContain(`${one.price} ${one.per}`);
      // How it ends is there with the price of each.
      expect(text(labels()[i])).toContain(one.keep);
    }
  });

  it('two memberships are two ways, and each sends its own', async () => {
    open();
    choose('tier:b');
    await pay();
    choose('tier:a');
    await pay();
    expect(form.submissions).toEqual([
      { journeySlug: 'deep', offerId: 'tier:b', id: 'c' },
      { journeySlug: 'deep', offerId: 'tier:a', id: 'c' },
    ]);
  });

  it('only one: nothing to choose, and it is sent', async () => {
    open({ offers: [MARROW], preselectedOfferId: 'tier:a' });
    expect(document.querySelector('input[type="radio"]')).toBeNull();
    expect(page()).toContain('£15 a month');
    await pay();
    expect(form.submissions[0]?.offerId).toBe('tier:a');
  });

  it('theirs went: said in a line that is read out', () => {
    address.searchParams.set('offer', 'subscription-monthly');
    open();
    expect(text(document.querySelector('form [role="status"]'))).toBe(
      m.checkout_way_gone()
    );
  });
});

describe('the button', () => {
  it('never says a price: with no script it could not follow what is marked', () => {
    open();
    expect(text(button())).toBe(m.drawn_co_pay());
    if (component) unmount(component);
    open({ signedIn: false });
    expect(text(button())).toBe(m.drawn_co_sign_in());
  });

  it('keeps the focus while it waits, and a second press sends nothing', async () => {
    open();
    button()?.focus();
    button()?.click();
    flushSync();
    expect(button()?.getAttribute('aria-disabled')).toBe('true');
    expect(text(button())).toBe(m.drawn_co_going());
    button()?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    flushSync();
    expect(form.submissions).toHaveLength(1);
    expect(document.activeElement).toBe(button());
  });

  it('says beside it that nothing is added, and the creator’s own note; of tax it says nothing, for nothing here knows it', () => {
    open({ priceNote: 'Write to me within a week and I give it back.' });
    const said = text(document.querySelector('form'));
    expect(said).toContain('Nothing is added to the price you see.');
    expect(said).not.toMatch(/VAT|tax/i);
    expect(said).toContain('Write to me within a week and I give it back.');
  });

  it('what did not work is read out, and what they chose stays marked', async () => {
    form.__reset({
      respond: () => ({ result: { success: false, error: 'Not just now.' } }),
    });
    open();
    choose('tier:a');
    await pay();
    expect(text(document.querySelector('[role="alert"]'))).toBe(
      'Not just now.'
    );
    expect(
      document.querySelector<HTMLInputElement>('input:checked')?.value
    ).toBe('tier:a');
  });
});

describe('nothing to pay for', () => {
  const nothingSold = () => {
    expect(document.querySelector('form')).toBeNull();
    expect(page()).not.toContain('£');
  };

  it.each([
    ['purchase_dispute', m.access_paused_dispute_purchase()],
    ['subscription_dispute', m.access_paused_dispute_subscription()],
  ])('a payment being looked into: %s', (disputeHold, line) => {
    open({ disputeHold });
    expect(page()).toContain(line);
    expect(document.querySelector('a[href^="mailto:"]')).not.toBeNull();
    nothingSold();
  });

  it('theirs already: the way in', () => {
    open({ enrolled: true });
    expect(document.querySelector('a.dr-btn')?.getAttribute('href')).toMatch(
      /\/journeys\/deep\/dashboard$/
    );
    nothingSold();
  });

  it('a long price is given its length, so its size fits its line', () => {
    open({
      offers: [{ ...MARROW, priceLabel: '£1,250.50' }],
      preselectedOfferId: 'tier:a',
    });
    expect(
      document
        .querySelector<HTMLElement>('.co-w__p b')
        ?.style.getPropertyValue('--co-n')
    ).toBe('9');
  });

  it('not on sale: said, with the way back to it', () => {
    open({ offers: [], preselectedOfferId: '' });
    expect(page()).toContain(m.drawn_co_closed());
    expect(document.querySelector('a.dr-btn')?.getAttribute('href')).toMatch(
      /\/journeys\/deep$/
    );
    nothingSold();
  });
});

describe('the drawing', () => {
  it('that does not load leaves no hole', () => {
    open();
    expect(document.querySelector('.co-art')).not.toBeNull();
    for (const img of document.querySelectorAll('.co-art img'))
      img.dispatchEvent(new Event('error'));
    flushSync();
    expect(document.querySelector('.co-art')).toBeNull();
    expect(document.querySelector('.co--art')).toBeNull();
  });
});
