/**
 * A portal's checkout: the way in that is on the screen is the way in that is
 * sent, however often they have to press.
 */
import { afterEach, expect, test, vi } from 'vitest';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import type { FakeRemoteForm } from '$tests/utils/fake-remote-form.svelte';

vi.mock('$app/state', () => ({
  page: {
    url: new URL(
      'http://of-blood-and-bones.lvh.me:3000/journeys/deep/checkout'
    ),
    params: { journeySlug: 'deep' },
  },
}));
vi.mock('$lib/remote/journey-checkout.remote', async () => {
  const { createFakeRemoteForm } = await import(
    '$tests/utils/fake-remote-form.svelte'
  );
  return { startJourneyCheckout: createFakeRemoteForm() };
});

import { startJourneyCheckout } from '$lib/remote/journey-checkout.remote';
import CheckoutPage from '../+page.svelte';

const form = startJourneyCheckout as unknown as FakeRemoteForm;
const offer = (id: string, name: string) => ({
  id,
  name,
  kind: 'subscription',
  priceLabel: '£9.00',
  cadenceLabel: 'a month',
  bullets: [],
});

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  form.__reset({ respond: undefined });
});

function open() {
  component = mount(CheckoutPage, {
    target: document.body,
    props: {
      data: {
        course: { id: 'c', slug: 'deep', title: 'Deep', kicker: null },
        offers: [
          offer('monthly', 'By the month'),
          offer('annual', 'By the year'),
        ],
        summary: { kicker: 'Portal', title: 'Deep', bullets: [] },
        preselectedOfferId: 'monthly',
        signedIn: true,
        enrolled: false,
        brandOverrides: null,
      },
    } as never,
  });
  flushSync();
}
const radio = (id: string) =>
  document.querySelector(`input[value="${id}"]`) as HTMLInputElement;
const shown = () =>
  document.querySelector('.offer--selected .offer__name')?.textContent;
const said = () =>
  document.querySelector('[role="alert"]')?.textContent?.trim();

function choose(id: string) {
  radio(id).checked = true;
  radio(id).dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}
async function pay() {
  document
    .querySelector('form')
    ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
}

test('refused once, the next press still sends what they chose', async () => {
  form.__reset({
    respond: () => ({ result: { success: false, error: 'Not just now.' } }),
  });
  open();
  choose('annual');
  await pay();
  expect(said()).toBe('Not just now.');
  expect(shown()).toBe('By the year');

  await pay();
  expect(form.submissions.map((sent) => sent.offerId)).toEqual([
    'annual',
    'annual',
  ]);
});

test('a request that never got through: the page, the choice, and it says so', async () => {
  form.__reset({
    respond: () => {
      throw new Error('Failed to fetch');
    },
  });
  open();
  choose('annual');
  await pay();
  expect(form.errorPages).toBe(0);
  expect(said()).toBe(m.checkout_refusal_problem());
  expect(radio('annual').checked).toBe(true);
  expect(shown()).toBe('By the year');
});
