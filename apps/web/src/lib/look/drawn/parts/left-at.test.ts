/**
 * @vitest-environment jsdom
 *
 * Where things stood is kept by the step of history: Back and Forward find
 * it, and the same address come to anew does not.
 */
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { HistorySteps } from './__fixtures__/history-steps';
import { leftAt, tellsWhere } from './left-at';

const steps = new HistorySteps();
beforeAll(() => vi.stubGlobal('navigation', steps));
afterAll(() => vi.unstubAllGlobals());

const stops: (() => void)[] = [];
afterEach(() => {
  while (stops.length) stops.pop()?.();
});
const stands = (name: string, at: unknown) =>
  stops.push(tellsWhere(name, () => at));

it('is there again on Back, and on Forward', () => {
  steps.go('/');
  stands('row Carry on', 3);
  steps.go('/library');
  expect(leftAt('row Carry on')).toBeNull();
  steps.back();
  expect(leftAt('row Carry on')).toBe(3);
  steps.go('/explore');
  steps.back();
  steps.back();
  steps.forward();
  expect(leftAt('row Carry on')).toBe(3);
});

it('is not there on the same address come to anew', () => {
  steps.go('/');
  stands('row Carry on', 3);
  steps.go('/library');
  steps.go('/');
  expect(leftAt('row Carry on')).toBeNull();
});

it('is not there when that step was left again with it at its start', () => {
  steps.go('/');
  let at: number | null = 3;
  stops.push(tellsWhere('row', () => at));
  steps.go('/library');
  steps.back();
  at = null;
  steps.go('/library');
  steps.back();
  expect(leftAt('row')).toBeNull();
});

it('is not given to another page that took the step’s place', () => {
  steps.go('/');
  stands('row', 3);
  steps.go('/library');
  steps.back();
  steps.replace('/membership');
  expect(leftAt('row')).toBeNull();
});

it('is no longer asked once it is gone, and the next of that name is', () => {
  steps.go('/');
  const stop = tellsWhere('row', () => 1);
  stands('row', 2);
  stop();
  steps.go('/library');
  steps.back();
  expect(leftAt('row')).toBe(2);
});

it('keeps nothing, and breaks nothing, where a browser has no such steps', () => {
  vi.stubGlobal('navigation', undefined);
  stands('row', 3);
  expect(leftAt('row')).toBeNull();
  vi.stubGlobal('navigation', steps);
});
