import { afterEach, describe, expect, it } from 'vitest';
import { keepsPlace } from './stood';

/** A list 400 tall on the screen, with a line of 50 at each 50 of it. */
function list(at: number) {
  const el = document.body.appendChild(document.createElement('div'));
  Object.defineProperty(el, 'clientHeight', { value: 400 });
  el.getBoundingClientRect = () => new DOMRect(0, 20, 200, 400);
  const line = el.appendChild(document.createElement('a'));
  line.setAttribute('aria-current', 'page');
  line.getBoundingClientRect = () =>
    new DOMRect(0, 20 + at * 50 - el.scrollTop, 200, 50);
  return el;
}
let off: (() => void) | undefined;
function open(course: string, at: number) {
  off?.();
  const el = list(at);
  off = keepsPlace(course)(el) as () => void;
  return el;
}
function scrolled(el: HTMLElement, to: number) {
  el.scrollTop = to;
  el.dispatchEvent(new Event('scroll'));
}
afterEach(() => {
  off?.();
  off = undefined;
  document.body.innerHTML = '';
});

describe('the list beside a practice', () => {
  it('stays where it stood when the next one is in sight', () => {
    scrolled(open('a', 4), 150);
    expect(open('a', 5).scrollTop).toBe(150);
  });

  it('comes to the one they are at when that is below it, or above', () => {
    // Line 20 is 1000 down: it stands a little above the middle.
    const el = open('b', 20);
    expect(el.scrollTop).toBe(1000 - 180);
    expect(open('b', 3).scrollTop).toBe(0);
    // Half behind the foot is not in sight.
    expect(open('b', 7).scrollTop).toBe(350 - 180);
  });

  it('knows each portal’s own', () => {
    scrolled(open('c', 4), 90);
    expect(open('d', 2).scrollTop).toBe(0);
    expect(open('c', 4).scrollTop).toBe(90);
  });
});
