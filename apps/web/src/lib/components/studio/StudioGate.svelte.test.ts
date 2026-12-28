/**
 * The frame around a space's studio pages: whoever may not open an address goes
 * to the dashboard, and the page is never drawn for them.
 *
 * Customers, Portals and the pricing questions had no guard of their own: a
 * creator who typed the address read "No customers yet".
 */

import { createRawSnippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const went = vi.hoisted(() => vi.fn(async (_to: string, _how?: unknown) => {}));
vi.mock('$app/navigation', () => ({ goto: went }));
vi.mock(
  '$app/state',
  () => import('$lib/components/support/__fixtures__/app-state.mock.svelte')
);

import { setPage } from '$lib/components/support/__fixtures__/app-state.mock.svelte';
import StudioGate from './StudioGate.svelte';

let component: ReturnType<typeof mount> | null = null;
beforeEach(() => went.mockClear());
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

const drawn = () => document.querySelector('#the-page') !== null;
function open(address: string, role: string | undefined, offered = false) {
  setPage(address);
  component = mount(StudioGate, {
    target: document.body,
    props: {
      role,
      offered,
      children: createRawSnippet(() => ({
        render: () => '<p id="the-page"></p>',
      })),
    },
  });
  flushSync();
}

const FOR_MANAGERS = [
  '/studio/analytics',
  '/studio/journeys',
  '/studio/journeys/new',
  '/studio/journeys/abc/curriculum',
  '/studio/portals',
  '/studio/portals/abc/price',
  '/studio/brand',
  '/studio/categories',
  '/studio/team',
  '/studio/customers',
  '/studio/settings',
  '/studio/monetisation',
  '/studio/monetisation/tiers/abc',
  '/studio/monetisation/pricing-faq',
  '/studio/monetisation/revenue-share',
  '/studio/payouts',
];
const FOR_THE_OWNER = [
  '/studio/subscribers',
  '/studio/sales',
  '/studio/billing',
];

describe('a creator', () => {
  test.each([
    ...FOR_MANAGERS,
    ...FOR_THE_OWNER,
  ])('goes to the dashboard from %s, and sees nothing of it', (address) => {
    open(address, 'creator');
    expect(drawn()).toBe(false);
    expect(went).toHaveBeenCalledWith('/studio', { replaceState: true });
  });

  test.each([
    '/studio',
    '/studio/content',
    '/studio/content/abc/edit',
    '/studio/media',
  ])('opens %s', (address) => {
    open(address, 'creator');
    expect(drawn()).toBe(true);
    expect(went).not.toHaveBeenCalled();
  });

  test('with an offer of ownership opens Settings, where it is answered', () => {
    open('/studio/settings', 'creator', true);
    expect(drawn()).toBe(true);
  });

  test('is let through when they move on to a page of theirs', () => {
    open('/studio/customers', 'creator');
    expect(drawn()).toBe(false);
    setPage('/studio');
    flushSync();
    expect(drawn()).toBe(true);
  });
});

describe('an admin', () => {
  test.each(FOR_MANAGERS)('opens %s', (address) => {
    open(address, 'admin');
    expect(drawn()).toBe(true);
    expect(went).not.toHaveBeenCalled();
  });

  test.each(FOR_THE_OWNER)('goes to the dashboard from %s', (address) => {
    open(address, 'admin');
    expect(drawn()).toBe(false);
    expect(went).toHaveBeenCalledWith('/studio', { replaceState: true });
  });
});

test('an owner opens all of it', () => {
  for (const address of [...FOR_MANAGERS, ...FOR_THE_OWNER]) {
    open(address, 'owner');
    expect(drawn()).toBe(true);
    if (component) unmount(component);
    component = null;
  }
  expect(went).not.toHaveBeenCalled();
});

test('a role that is not known yet sends nobody away', () => {
  open('/studio/team', undefined);
  expect(drawn()).toBe(true);
  expect(went).not.toHaveBeenCalled();
});
