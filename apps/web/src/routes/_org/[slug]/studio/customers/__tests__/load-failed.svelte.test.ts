/**
 * Studio → Customers: "No customers yet" is said only when there are none.
 *
 * - A failed read used to say it too: an owner with customers read that they
 *   had none. Now it says that it couldn't load them, with Retry.
 * - A search or a filter that nobody matches used to say it as well, and took
 *   the search box away, so there was no way back but the address bar.
 *
 * Mounts the real page; the read is a query as kit hands it to the page.
 */

import type { CustomerListItem } from '@codex/admin';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  type KitQuery,
  kitQuery,
} from '$lib/components/studio/__fixtures__/kit-query.mock.svelte';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

type Page = {
  items: CustomerListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};
const remote = vi.hoisted(() => ({ read: null as unknown }));

vi.mock('$app/navigation', () => ({
  goto: vi.fn(async () => {}),
  invalidateAll: vi.fn(async () => {}),
}));
vi.mock(
  '$app/state',
  () => import('$lib/components/support/__fixtures__/app-state.mock.svelte')
);
vi.mock('$lib/remote/admin.remote', async () => ({
  ...(await import(
    '$lib/components/studio/__fixtures__/admin-remote.mock.svelte'
  )),
  getCustomers: () => (remote.read as KitQuery<Page>).get(),
  listAdminContent: async () => ({ items: [] }),
}));

import { setPage } from '$lib/components/support/__fixtures__/app-state.mock.svelte';
import CustomersPage from '../+page.svelte';

const ORG = { id: '00000000-0000-4000-8000-000000000001', name: 'Hollow Oak' };
const ELLEN = {
  userId: 'ellen',
  name: 'Ellen',
  email: 'ellen@example.test',
  createdAt: '2026-01-01T00:00:00Z',
  totalPurchases: 1,
  totalSpentCents: 4200,
} as unknown as CustomerListItem;
const pageOf = (items: CustomerListItem[]): Page => ({
  items,
  pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 },
});

let component: ReturnType<typeof mount> | null = null;
let read: KitQuery<Page>;

beforeEach(() => {
  read = kitQuery<Page>();
  remote.read = read;
});

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

function open(address = '/studio/customers') {
  setPage(address);
  component = mount(CustomersPage, {
    target: document.body,
    props: { data: { org: ORG, userRole: 'owner' } } as never,
  });
  flushSync();
}
const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const alert = () =>
  document.querySelector('[data-testid="customers-load-error"]');
const search = () =>
  document.querySelector<HTMLInputElement>('input[type="search"]');
const settle = async () => {
  for (let turn = 0; turn < 4; turn++)
    await new Promise((r) => setTimeout(r, 0));
  flushSync();
};

describe('the read failed', () => {
  test('says so, and never that there are none', async () => {
    open();
    read.fail();
    await settle();
    expect(alert()?.textContent).toContain(m.studio_customers_load_failed());
    expect(text()).not.toContain(m.studio_customers_empty());
  });

  test('Retry brings them, and says nothing false meanwhile', async () => {
    open();
    read.fail();
    await settle();
    alert()?.querySelector('button')?.click();
    await settle();
    expect(alert()).not.toBeNull();
    expect(text()).not.toContain(m.studio_customers_empty());
    read.land(pageOf([ELLEN]));
    await settle();
    expect(alert()).toBeNull();
    expect(text()).toContain('Ellen');
  });
});

describe('the read landed', () => {
  test('with nobody at all: none yet', async () => {
    open();
    read.land(pageOf([]));
    await settle();
    expect(alert()).toBeNull();
    expect(text()).toContain(m.studio_customers_empty());
  });

  test.each([
    'search=nobody',
    'joined=last7',
    'spend=over100',
    'contentId=x',
  ])('with nobody for ?%s: says that, and keeps the search to change it', async (asked) => {
    open(`/studio/customers?${asked}`);
    read.land(pageOf([]));
    await settle();
    expect(text()).not.toContain(m.studio_customers_empty());
    expect(text()).toContain(m.studio_customers_none_match());
    expect(search()).not.toBeNull();
  });
});
