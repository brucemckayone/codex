import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true }));

import { USER_SCOPED_LOCAL_KEYS } from '$lib/client/user-scoped-state';
import {
  groupOpen,
  parseClosedGroups,
  SIDEBAR_GROUPS_KEY,
  serializeClosedGroups,
  setGroupOpen,
} from './sidebar-groups.svelte';

describe('the sidebar lists you can close (prototype H, side.js sec)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('reads what was stored, and anything unreadable as none closed', () => {
    expect([...parseClosedGroups('["history"]')]).toEqual(['history']);
    expect([...parseClosedGroups('["history","portals","nope"]')]).toEqual([
      'portals',
      'history',
    ]);
    expect(parseClosedGroups('{oops').size).toBe(0);
    expect(parseClosedGroups(null).size).toBe(0);
    expect(serializeClosedGroups(new Set(['history', 'portals']))).toBe(
      '["portals","history"]'
    );
  });

  it('both start open; closing one is remembered in this browser, for this person only', () => {
    expect(groupOpen('portals')).toBe(true);
    expect(groupOpen('history')).toBe(true);
    setGroupOpen('history', false);
    expect(groupOpen('history')).toBe(false);
    expect(groupOpen('portals')).toBe(true);
    expect(localStorage.getItem(SIDEBAR_GROUPS_KEY)).toBe('["history"]');
    setGroupOpen('history', true);
    expect(localStorage.getItem(SIDEBAR_GROUPS_KEY)).toBe('[]');
    expect(USER_SCOPED_LOCAL_KEYS).toContain(SIDEBAR_GROUPS_KEY);
  });

  it('a list remembered closed draws open while the page hydrates, and folds once it wakes', async () => {
    vi.resetModules();
    localStorage.setItem(SIDEBAR_GROUPS_KEY, '["portals"]');
    const fresh = await import('./sidebar-groups.svelte');
    expect(fresh.groupOpen('portals')).toBe(true);
    fresh.loadClosedGroups();
    expect(fresh.groupOpen('portals')).toBe(false);
    expect(fresh.groupOpen('history')).toBe(true);
  });
});
