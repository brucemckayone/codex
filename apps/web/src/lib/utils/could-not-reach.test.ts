/**
 * `couldNotReach` and `purchaseOutcome` (Codex-4mxee.10.9): with the network
 * off, play, follow and buy say the server could not be reached. Checked in
 * a browser on 2026-12-16: buy swapped the whole page for the 500 page
 * ("Failed to fetch"), play said "This could not be loaded", and the piece's
 * follow toast carried the browser's "Failed to fetch".
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { couldNotReach, purchaseOutcome } from './could-not-reach';

afterEach(() => {
  vi.restoreAllMocks();
});

const offline = () =>
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

describe('couldNotReach', () => {
  it('is true when the browser is offline, whatever the error', () => {
    offline();
    expect(couldNotReach()).toBe(true);
    expect(couldNotReach(new Error('anything'))).toBe(true);
  });

  it("is true for fetch's own failure, in each browser's words", () => {
    for (const message of [
      'Failed to fetch',
      'NetworkError when attempting to fetch resource.',
      'Load failed',
    ]) {
      expect(couldNotReach(new TypeError(message)), message).toBe(true);
    }
  });

  it('is false for an answer the server gave, or a bug', () => {
    expect(couldNotReach(new Error('Forbidden'))).toBe(false);
    expect(couldNotReach({ status: 500 })).toBe(false);
    expect(couldNotReach(new TypeError('x is not a function'))).toBe(false);
    expect(couldNotReach(undefined)).toBe(false);
  });
});

describe('purchaseOutcome (the buy button, after the form posts)', () => {
  it('goes to checkout on a session URL', () => {
    expect(
      purchaseOutcome({ type: 'success', data: { sessionUrl: 'https://x' } })
    ).toBe('checkout');
  });

  it('keeps the page and says the server was not reached, offline', () => {
    expect(
      purchaseOutcome({
        type: 'error',
        error: new TypeError('Failed to fetch'),
      })
    ).toBe('unreachable');
    offline();
    expect(purchaseOutcome({ type: 'error', error: new Error('x') })).toBe(
      'unreachable'
    );
  });

  it("leaves everything else to the form's own update", () => {
    expect(purchaseOutcome({ type: 'failure', data: {} })).toBe('update');
    expect(purchaseOutcome({ type: 'error', error: new Error('Server') })).toBe(
      'update'
    );
    expect(purchaseOutcome({ type: 'success', data: {} })).toBe('update');
  });
});
