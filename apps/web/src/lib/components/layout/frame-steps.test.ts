// @vitest-environment node
/**
 * Back steps through what you opened (Codex-4mxee.4.5, round 9): each sheet
 * and the search is a history step, so Back closes it before it leaves the
 * page.
 */
import { describe, expect, it } from 'vitest';
import { closeStepMove, openStepMove, stepsOpen } from './frame-steps';

describe('opening a step', () => {
  it('pushes a step when nothing is open', () => {
    expect(openStepMove('search', undefined)).toBe('push');
  });

  it('does nothing when that step is already open', () => {
    expect(openStepMove('search', 'search')).toBeNull();
  });

  it('swaps one open step for another in place, so one Back closes it', () => {
    expect(openStepMove('search', 'you')).toBe('replace');
  });
});

describe('closing a step', () => {
  it('goes Back when its own control closes it', () => {
    expect(closeStepMove('you', 'you', false)).toBe('back');
  });

  it('leaves the step when it closes because something in it was opened', () => {
    // Back from what was opened returns to the step (round 9: "Back from
    // that topic returns to search").
    expect(closeStepMove('search', 'search', true)).toBeNull();
  });

  it('does nothing when Back already closed it', () => {
    expect(closeStepMove('search', undefined, false)).toBeNull();
    expect(closeStepMove('search', 'you', false)).toBeNull();
  });
});

describe('what is open on a step', () => {
  it('follows the history entry', () => {
    expect(stepsOpen('search')).toEqual({ search: true, you: false });
    expect(stepsOpen('you')).toEqual({ search: false, you: true });
    expect(stepsOpen(undefined)).toEqual({ search: false, you: false });
  });
});

describe('a piece’s peek is a step too (Codex-4mxee.9.1)', () => {
  it('opens neither the search nor You, so Back from it brings back what was open', () => {
    expect(stepsOpen('piece')).toEqual({ search: false, you: false });
    expect(openStepMove('search', 'piece')).toBe('replace');
  });
});
