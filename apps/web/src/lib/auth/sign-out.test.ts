/**
 * Sign-out clears this origin before it leaves (Codex-4mxee.10.9): the
 * person's keys are gone by the time the form posts. That every control goes
 * through `signOut` is sign-out-controls.test.ts.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  USER_SCOPED_LOCAL_KEYS,
  USER_SCOPED_SESSION_KEYS,
} from '$lib/client/user-scoped-state';

const order = vi.hoisted(() => [] as string[]);
const posted = vi.hoisted(() => ({ keysLeft: -1 }));

vi.mock('$app/environment', () => ({
  browser: true,
  dev: false,
  building: false,
  version: 'test',
}));
vi.mock('$lib/collections/progress-sync', () => ({
  sendUnsyncedProgressNow: vi.fn(() => {
    order.push('progress sent');
  }),
}));
vi.mock('$lib/utils/navigation', () => ({
  submitFormPost: vi.fn((action: string) => {
    order.push(`posted ${action}`);
    posted.keysLeft = USER_SCOPED_LOCAL_KEYS.filter(
      (key) => localStorage.getItem(key) !== null
    ).length;
  }),
}));

import { signOut } from './sign-out';

describe('signOut', () => {
  beforeEach(() => {
    order.length = 0;
    posted.keysLeft = -1;
    localStorage.clear();
    sessionStorage.clear();
  });

  it("clears the person's keys on this origin before the sign-out posts", () => {
    for (const key of USER_SCOPED_LOCAL_KEYS) localStorage.setItem(key, '{}');
    for (const key of USER_SCOPED_SESSION_KEYS)
      sessionStorage.setItem(key, '1');
    localStorage.setItem('codex-state-owner', 'user-viewer');
    localStorage.setItem(
      'codex-dismissals',
      JSON.stringify({ 's:price-note:t1': { data: { key: 'price-note:t1' } } })
    );

    signOut();

    expect(posted.keysLeft).toBe(0);
    for (const key of USER_SCOPED_LOCAL_KEYS)
      expect(localStorage.getItem(key), key).toBeNull();
    for (const key of USER_SCOPED_SESSION_KEYS)
      expect(sessionStorage.getItem(key), key).toBeNull();
    expect(localStorage.getItem('codex-state-owner')).toBeNull();
  });

  it('sends unsynced progress first, then posts /logout', () => {
    signOut();

    expect(order).toEqual(['progress sent', 'posted /logout']);
  });

  it("keeps what is not the person's: the org's catalogue", () => {
    localStorage.setItem('codex-org-catalogue', '{"org-1":{}}');

    signOut();

    expect(localStorage.getItem('codex-org-catalogue')).toBe('{"org-1":{}}');
  });

  it('clears again as the page goes: a read that lands meanwhile leaves nothing', () => {
    signOut();
    // The answer is on its way; Saved comes in and is kept again.
    localStorage.setItem('codex-saved', '{"s:piece":{}}');

    window.dispatchEvent(new Event('pagehide'));

    expect(localStorage.getItem('codex-saved')).toBeNull();
  });

  it('leaves the page with nothing to see, once it goes and not before', () => {
    const root = document.documentElement;
    root.removeAttribute('style');
    signOut();
    expect(root.style.display).toBe('');

    window.dispatchEvent(new Event('pagehide'));

    expect(root.style.display).toBe('none');
    root.removeAttribute('style');
  });
});
