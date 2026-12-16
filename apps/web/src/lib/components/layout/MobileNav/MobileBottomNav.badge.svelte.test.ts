/**
 * The dock's dot on Your library (Codex-4mxee.10.6; prototype H, kit/app.js
 * `.ap-dot`): while something of this org's is saved, read live, so a save
 * or an unsave moves it at once, with no polling. Found by its meaning
 * (`data-badge="saved"`), never by its place; its words reach a screen
 * reader through the tab's description.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock(
  '$app/state',
  () => import('$lib/components/support/__fixtures__/app-state.mock.svelte')
);
vi.mock('$lib/collections', () => import('./__fixtures__/saved-live.svelte'));
const { store, loadSavedFromServer } = vi.hoisted(() => ({
  store: { state: new Map<string, unknown>() },
  loadSavedFromServer: vi.fn(async () => true),
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: store,
  loadSavedFromServer,
}));
vi.mock('$lib/piece/piece-page', () => ({ freshSaved: () => true }));

import { setPage } from '$lib/components/support/__fixtures__/app-state.mock.svelte';
import { live } from './__fixtures__/saved-live.svelte';
import MobileBottomNav from './MobileBottomNav.svelte';

const ORG = 'org-1';
const saved = (id: string, organizationId: string) => ({
  content: { id, organizationId },
});

let component: ReturnType<typeof mount> | null = null;
beforeEach(() => {
  live.data = [];
  store.state = new Map([['kept', {}]]);
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

function mountDock(orgId: string | null = ORG) {
  setPage('/');
  component = mount(MobileBottomNav, {
    target: document.body,
    props: {
      variant: 'org',
      inside: true,
      orgId,
      onSearchClick: vi.fn(),
      onMoreClick: vi.fn(),
    },
  });
  flushSync();
}

const library = () =>
  document.querySelector<HTMLAnchorElement>('a.dock__tab[href="/library"]');
const dot = () => document.querySelector<HTMLElement>('[data-badge="saved"]');

describe('the dock’s dot on Your library', () => {
  test('none while nothing is saved', () => {
    mountDock();
    expect(dot()).toBeNull();
    expect(library()?.hasAttribute('aria-describedby')).toBe(false);
  });

  test('a save shows it on Your library, said to a screen reader; an unsave takes it away', () => {
    mountDock();
    live.data = [saved('a', ORG)];
    flushSync();

    expect(dot()).not.toBeNull();
    expect(library()?.contains(dot())).toBe(true);
    expect(library()?.getAttribute('aria-describedby')).toBe(dot()?.id);
    expect(dot()?.textContent?.trim()).toBe('Something saved');

    live.data = [];
    flushSync();
    expect(dot()).toBeNull();
    expect(library()?.hasAttribute('aria-describedby')).toBe(false);
  });

  test('another org’s Saved does not count', () => {
    mountDock();
    live.data = [saved('a', 'org-2')];
    flushSync();
    expect(dot()).toBeNull();
  });

  test('a device that holds no Saved reads it once; one that holds some does not', () => {
    store.state = new Map();
    mountDock();
    expect(loadSavedFromServer).toHaveBeenCalledTimes(1);
    if (component) unmount(component);
    component = null;

    store.state = new Map([['kept', {}]]);
    loadSavedFromServer.mockClear();
    mountDock();
    expect(loadSavedFromServer).not.toHaveBeenCalled();
  });
});
