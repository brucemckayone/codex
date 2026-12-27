/** How wide words are, reckoned without a browser, beside what Chromium drew them at (Libre Baskerville at 600, 1000 px). */
import { expect, it } from 'vitest';
import { letterWidth } from './letters';

// The pound sign was not known once, and taken for the widest letter there is: every price stood a tenth too small.
it.each([
  ['£4.99', 2.928],
  ['£898', 2.615],
  ['£1,249.99', 4.911],
  ['€', 0.748],
  ['$', 0.637],
  ['¥', 0.835],
  ['MARROW', 5.644],
])('%s', (text, drawn) => {
  expect(Math.abs(letterWidth(text, 0) / drawn - 1)).toBeLessThan(0.012);
});
