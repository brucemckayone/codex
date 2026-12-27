/** The small words of the opening, where the thread passes over them. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Loose } from './loose';
import { crosses, makeOver } from './over';

/** A thread straight across at this height, 20 wide, from 0 to 200. */
const across = (y: number): Loose => ({
  who: -1,
  seed: 1,
  P: Float64Array.from({ length: 22 }, (_, i) => (i % 2 ? y : i * 10)),
  half: new Float64Array(11).fill(10),
});
const boxOf = (el: Element) => {
  const t = el.matches('.line') ? 100 : 200;
  return { l: 40, t, r: 340, b: t + 30, w: 300, h: 30 };
};
let over: ReturnType<typeof makeOver>;
const words = () => [...document.querySelectorAll<HTMLElement>('p')];
const copies = () => [...document.querySelectorAll<HTMLElement>('.over')];
const shown = () =>
  copies()
    .filter((el) => !el.hidden)
    .map((el) => el.parentElement?.className);

beforeEach(() => {
  document.body.innerHTML = `
    <svg><defs></defs></svg>
    <p class="line"><span data-word="line">For the weight you carry</span></p>
    <p class="how" id="how">Each line is a practice. <button type="button" class="touch" id="b">Touch one.</button></p>`;
  over = makeOver(document.querySelector('defs') as Element);
  over.read(words(), boxOf);
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

it('shows nothing at rest, and then only the words the thread lies behind', () => {
  expect(shown()).toEqual([]);
  over.cut(null, '');
  expect(shown()).toEqual([]);
  over.cut(across(110), 'M0 100Z');
  expect(shown()).toEqual(['line']);
  over.cut(across(215), 'M0 205Z');
  expect(shown()).toEqual(['how']);
  over.cut(across(165), 'M0 155Z');
  expect(shown()).toEqual([]);
});

it('cuts a copy to the thread where the thread is, seen from the words', () => {
  over.cut(across(110), 'M0 100Z');
  const path = document.querySelector('#gathering-over-0 path');
  expect(path?.getAttribute('d')).toBe('M0 100Z');
  expect(path?.getAttribute('transform')).toBe('translate(-40 -100)');
  expect(copies()[0].style.clipPath).toContain('#gathering-over-0');
});

it('is for the eye only: the words are heard once, and pressed once', () => {
  expect(copies().map((el) => el.textContent)).toEqual([
    'For the weight you carry',
    'Each line is a practice. Touch one.',
  ]);
  expect(
    copies().every(
      (el) =>
        el.ariaHidden === 'true' || el.getAttribute('aria-hidden') === 'true'
    )
  ).toBe(true);
  expect(document.querySelectorAll('button')).toHaveLength(1);
  expect(document.querySelectorAll('#b, #how')).toHaveLength(2);
  expect(copies()[1].querySelector('.touch')?.tagName).toBe('SPAN');
  // The maker finds a word by its mark, and types into the one that is read.
  expect(document.querySelectorAll('[data-word]')).toHaveLength(1);
});

it('has one copy of each when the words are read again, and none when it is over', () => {
  over.read(words(), boxOf);
  expect(copies()).toHaveLength(2);
  expect(document.querySelectorAll('clipPath')).toHaveLength(2);
  over.forget();
  expect(copies()).toEqual([]);
  expect(document.querySelectorAll('clipPath')).toHaveLength(0);
});

it('knows ink from what is beside it', () => {
  const box = { l: 0, t: 0, r: 100, b: 20, w: 100, h: 20 };
  expect(crosses(across(29), box)).toBe(true);
  expect(crosses(across(31), box)).toBe(false);
});
