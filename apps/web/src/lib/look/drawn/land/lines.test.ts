/**
 * The drawings keep off the words of the visitors' bar, which is at the top of
 * the page. Measured while it has come back over the page, it is still there.
 */
import { afterEach, expect, it } from 'vitest';
import { linesIn } from './lines';

const put = (el: Element, top: number, height = 40) => {
  el.getBoundingClientRect = () => new DOMRect(10, top, 200, height);
};
afterEach(() => {
  document.body.innerHTML = '';
});

it('a bar that has come back is measured where it belongs', () => {
  document.body.innerHTML =
    '<div class="org-layout"><header class="vb"><i class="mark"></i></header><main><div class="page"><i class="mark"></i></div></main></div>';
  const one = (selector: string) => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(selector);
    return el;
  };
  const [bar, page] = [one('.vb'), one('.page')];
  const said = () => {
    const { rectOf, linesOf } = linesIn(page, '.mark');
    return [
      rectOf(one('.vb .mark')).y,
      linesOf(one('.vb .mark'))[0]?.[1],
      rectOf(one('.page .mark')).y,
    ];
  };
  // At the top of the page: the page begins 81 down, under the bar.
  put(one('.org-layout'), 0);
  put(page, 81);
  put(bar, 0);
  put(one('.vb .mark'), 20);
  put(one('.page .mark'), 500);
  const before = said();
  expect(before).toEqual([-61, -61, 419]);
  // Scrolled 2,000 down, with the bar back over the page.
  put(one('.org-layout'), -2000);
  put(page, 81 - 2000);
  put(one('.page .mark'), 500 - 2000);
  bar.setAttribute('data-lifted', '');
  expect(said()).toEqual(before);
});
