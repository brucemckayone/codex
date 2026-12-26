/**
 * The questions under the plans (Codex-a66cp): the space's own; ours where it
 * wrote none; and none at all where they could not be read, for ours might say
 * the opposite of what the space promises. The page asks for them once it is
 * there, of an address a visitor may read as well as a member, and until it is
 * answered nothing stands in for them.
 */

import { afterEach, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/state', () => ({
  page: { url: new URL('https://films.revelations.studio/pricing') },
}));
vi.mock('$app/navigation', () => ({
  invalidate: vi.fn(async () => {}),
  invalidateAll: vi.fn(async () => {}),
}));
vi.mock('$lib/remote/subscription.remote', () => ({
  previewSubscriptionTierChange: vi.fn(),
  changeSubscriptionTier: vi.fn(),
  createSubscriptionCheckoutSession: vi.fn(),
  reactivateSubscription: vi.fn(),
  resumeSubscription: vi.fn(),
}));
vi.mock('$lib/remote/account.remote', () => ({ openBillingPortal: vi.fn() }));
const { ask, fromSettings } = vi.hoisted(() => ({
  ask: vi.fn(),
  fromSettings: vi.fn(),
}));
vi.mock('$lib/remote/pricing-questions.remote', () => ({
  getPricingQuestions: ask,
}));
vi.mock('$lib/remote/branding.remote', () => ({ getPricingFaq: fromSettings }));
vi.mock('$lib/collections', () => ({
  invalidateCollection: vi.fn(async () => {}),
}));

import PricingPage from '../+page.svelte';

const THEIRS = [
  { id: 'a', question: 'May I leave?', answer: 'After a year.', order: 0 },
  { id: 'b', question: 'Is it for me?', answer: 'Come and see.', order: 1 },
];
const OURS = 'Can I cancel anytime?';

const PLAN = {
  id: 'plan-1',
  organizationId: 'org-1',
  name: 'Heartwood',
  description: 'All of it',
  sortOrder: 1,
  priceMonthly: 500,
  priceAnnual: 5000,
  isRecommended: false,
  isActive: true,
};

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  ask.mockReset();
  fromSettings.mockReset();
});

async function settle() {
  // The arrival's helper is a module of its own, read after the page.
  for (let i = 0; i < 5; i++) await new Promise((done) => setTimeout(done));
  flushSync();
}
async function show(answer: () => Promise<unknown>, isAuthenticated = false) {
  ask.mockImplementation(answer);
  component = mount(PricingPage, {
    target: document.body,
    props: {
      data: {
        org: { id: 'org-1', slug: 'hollow-oak', name: 'Hollow Oak' },
        tiers: [PLAN],
        currentSubscription: { data: null, loadError: false },
        isAuthenticated,
        enableSubscriptions: true,
        contentPreview: Promise.resolve([]),
        portals: Promise.resolve([]),
        stats: Promise.resolve(null),
        forContent: Promise.resolve(null),
      },
    } as never,
  });
  flushSync();
  await settle();
}
const asked = () =>
  [...document.querySelectorAll('.faq__list .accordion-trigger')].map((el) =>
    el.textContent?.trim()
  );
const held = () => document.querySelectorAll('.faq__held-row').length;
const text = () => document.body.textContent ?? '';

test.each([
  ['a visitor', false],
  ['a member', true],
])('%s is shown what the space wrote, and none of ours', async (_, signedIn) => {
  await show(async () => THEIRS, signedIn);
  expect(asked()).toEqual(['May I leave?', 'Is it for me?']);
  expect(text()).not.toContain(OURS);
  expect(held()).toBe(0);
});

test('where it wrote none, ours stand', async () => {
  await show(async () => []);
  expect(asked()).toHaveLength(6);
  expect(asked()).toContain(OURS);
});

test.each([
  ['it could not be read', async () => null],
  ['there is no line', () => Promise.reject(new TypeError('Failed to fetch'))],
])('when %s: no questions, no heading over nothing, and no place held', async (_, answer) => {
  await show(answer);
  expect(asked()).toEqual([]);
  expect(text()).not.toContain(OURS);
  expect(document.querySelector('.faq')).toBeNull();
  expect(document.querySelector('#faq-title')).toBeNull();
});

test('while the answer is out, three rows are held and nothing of ours is drawn', async () => {
  const { promise, resolve } = Promise.withResolvers<typeof THEIRS>();
  await show(() => promise);
  expect(asked()).toEqual([]);
  expect(text()).not.toContain(OURS);
  expect(document.querySelector('#faq-title')).toBeNull();
  expect(held()).toBe(3);

  resolve(THEIRS);
  await vi.waitFor(() =>
    expect(asked()).toEqual(['May I leave?', 'Is it for me?'])
  );
  expect(held()).toBe(0);
});

test('a question is plain text, whatever it holds', async () => {
  const words = '<img src=x onerror=alert(1)> Is it for me?';
  await show(async () => [{ ...THEIRS[0], question: words, answer: words }]);
  expect(asked()).toEqual([words]);
  expect(document.querySelector('.faq__list img')).toBeNull();
});

test('they are asked for once, by the space, and not again for the other billing; the settings are never asked', async () => {
  await show(async () => THEIRS);
  const [month, year] = document.querySelectorAll<HTMLButtonElement>(
    '.billing-toggle [role="radio"]'
  );
  year?.click();
  await settle();
  expect(year?.getAttribute('aria-checked')).toBe('true');
  month?.click();
  await settle();
  expect(asked()).toHaveLength(2);
  expect(ask).toHaveBeenCalledExactlyOnceWith('hollow-oak');
  expect(fromSettings).not.toHaveBeenCalled();
});
