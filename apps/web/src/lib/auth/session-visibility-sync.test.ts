import { describe, expect, it } from 'vitest';
import { decideAuthRevalidation } from './session-visibility-sync';

const BASE = {
  visibilityState: 'visible' as const,
  here: 'sam' as string | null,
  madeFor: 'sam' as string | null,
  nowMs: 1_000_000,
  lastRecheckMs: 0,
  cooldownMs: 60_000,
};
const NOBODY = { here: null, madeFor: null };
const somebodyElse = { action: 'invalidate', reason: 'somebody-else' };
const none = { action: 'none' };

describe('decideAuthRevalidation', () => {
  it('skips when the tab is not visible', () => {
    for (const visibilityState of ['hidden', 'prerender'] as const) {
      expect(
        decideAuthRevalidation({ ...BASE, here: null, visibilityState })
      ).toEqual(none);
    }
  });

  it.each([
    ['they signed out in another tab', null, 'sam'],
    ['another signed in after them', 'priya', 'sam'],
    ['they signed in in another tab', 'sam', null],
  ])('asks at once when %s, whatever the cooldown', (_what, here, madeFor) => {
    expect(
      decideAuthRevalidation({
        ...BASE,
        here,
        madeFor,
        lastRecheckMs: BASE.nowMs - 1,
      })
    ).toEqual(somebodyElse);
  });

  it('leaves the page of somebody who is still here', () => {
    expect(decideAuthRevalidation(BASE)).toEqual(none);
  });

  it('asks again for nobody, once the cooldown has passed', () => {
    const at = (nowMs: number) =>
      decideAuthRevalidation({ ...BASE, ...NOBODY, nowMs, lastRecheckMs: 1 });
    expect(at(60_000)).toEqual(none);
    expect(at(60_001)).toEqual({
      action: 'invalidate',
      reason: 'unauthenticated-recheck',
    });
  });
});
