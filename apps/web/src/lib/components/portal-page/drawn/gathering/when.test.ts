/** When each line moves. Everything has to have arrived by the end of the page. */
import { expect, it } from 'vitest';
import { comeBy } from './when';

const TIMES = { early: [100, 300], late: [900, 1000], none: [50, 50] } as const;

it('goes from nothing to all of it between the two heights', () => {
  expect(comeBy(TIMES, 200, false)).toEqual({ early: 0.5, late: 0, none: 1 });
  expect(comeBy(TIMES, 0, false)).toEqual({ early: 0, late: 0, none: 0 });
  expect(comeBy(TIMES, 5000, false)).toEqual({ early: 1, late: 1, none: 1 });
});

it('has everything where it belongs when less motion is asked for', () => {
  expect(comeBy(TIMES, 0, true)).toEqual({ early: 1, late: 1, none: 1 });
});
