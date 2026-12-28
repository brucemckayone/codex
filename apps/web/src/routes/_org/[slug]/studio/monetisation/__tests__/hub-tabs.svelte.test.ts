/**
 * Studio → Monetisation hub: every tab leads to a page the viewer may open.
 *
 * An admin was once offered Subscriptions and sent back from it, then no longer
 * offered it. Since the owner's decision of 28 December 2026 an admin may change
 * the plans, so the hub has the same three tabs for whoever may open it.
 *
 * Mounts the real `+layout.svelte`; `$app/state` is a plain object a test
 * sets before mounting.
 */

import { createRawSnippet } from 'svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const appState = vi.hoisted(() => ({
  page: {
    url: new URL(
      'http://studio-alpha.lvh.me:3000/studio/monetisation/revenue-share'
    ),
    data: {} as { userRole?: string },
  },
}));

vi.mock('$app/state', () => ({
  page: appState.page,
  navigating: null,
}));

import MonetisationLayout from '../+layout.svelte';

let component: ReturnType<typeof mount> | null = null;

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

function mountAs(userRole: string | undefined) {
  appState.page.data = userRole === undefined ? {} : { userRole };
  component = mount(MonetisationLayout, {
    target: document.body,
    props: {
      children: createRawSnippet(() => ({ render: () => '<p>leaf</p>' })),
    },
  });
  flushSync();
}

const tabs = () =>
  [...document.querySelectorAll('.tab-trigger')].map((a) =>
    a.textContent?.trim()
  );

describe('the hub tabs', () => {
  test.each(['admin', 'owner'])('the %s gets all three', (role) => {
    mountAs(role);
    expect(tabs()).toEqual([
      m.monetisation_subscriptions_title(),
      m.monetisation_revenue_share_title(),
      m.monetisation_pricing_faq_title(),
    ]);
  });

  test('before the role has loaded, the tab stays, so it never pops in for the owner', () => {
    mountAs(undefined);
    expect(tabs()).toContain(m.monetisation_subscriptions_title());
  });
});
