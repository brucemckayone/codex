/**
 * Every page of a space's studio stands inside `StudioGate`: a creator who
 * types the address of Customers gets the dashboard and none of the page.
 *
 * Mounts the studio's real frame with a page in it.
 */

import { createRawSnippet } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const went = vi.hoisted(() => vi.fn(async (_to: string, _how?: unknown) => {}));
vi.mock('$app/navigation', () => ({
  goto: went,
  invalidate: vi.fn(async () => {}),
  invalidateAll: vi.fn(async () => {}),
}));
vi.mock(
  '$app/state',
  () => import('$lib/components/support/__fixtures__/app-state.mock.svelte')
);
vi.mock('$lib/components/studio/media-library/UploadTray.svelte', () => ({
  default: () => {},
}));

import { setPage } from '$lib/components/support/__fixtures__/app-state.mock.svelte';
import StudioLayout from '../+layout.svelte';

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  went.mockClear();
});

function open(address: string, userRole: string) {
  setPage(address);
  component = mount(StudioLayout, {
    target: document.body,
    props: {
      data: {
        org: { id: 'o', name: 'Hollow Oak', slug: 'hollow-oak' },
        orgs: [],
        userRole,
        studioUser: { name: 'Ellen', email: 'ellen@example.test' },
        badgeCounts: { draftContent: 0 },
        pendingOwnershipOffer: null,
      },
      children: createRawSnippet(() => ({
        render: () => '<p id="the-page"></p>',
      })),
    } as never,
  });
  flushSync();
  return document.querySelector('main #the-page') !== null;
}

test('a creator at Customers goes to the dashboard', () => {
  expect(open('/studio/customers', 'creator')).toBe(false);
  expect(went).toHaveBeenCalledWith('/studio', { replaceState: true });
});

test('an admin at Customers has the page', () => {
  expect(open('/studio/customers', 'admin')).toBe(true);
  expect(went).not.toHaveBeenCalled();
});
