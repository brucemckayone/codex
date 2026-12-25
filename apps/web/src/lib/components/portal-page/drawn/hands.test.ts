/**
 * Where a hand is on a drawn page. The rule that matters: a press that begins
 * on a control is that control's alone, or people whose hands are slow or not
 * steady cannot buy.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hands } from './hands';

let root: HTMLElement;
let life: AbortController;
const tell = vi.fn();

beforeEach(() => {
  root = document.createElement('div');
  root.innerHTML = `
    <p id="wall">The wall</p>
    <a id="link" href="#ways"><span>Begin</span></a>
    <form><label id="way"><input type="radio" /><b>£49</b></label>
      <button id="pay">Begin for £49</button></form>
    <details><summary id="more">Show the other</summary></details>
    <button id="rest" data-hand>Rest your hand here</button>`;
  document.body.appendChild(root);
  life = new AbortController();
  tell.mockReset();
  hands(root, life.signal, tell);
});
afterEach(() => {
  life.abort();
  root.remove();
});

/** jsdom has no PointerEvent of its own with these in it. */
function press(
  type: string,
  on: string,
  { x = 0, kind = 'touch', id = 1 } = {}
): Event {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: 5,
  });
  Object.assign(event, { pointerId: id, isPrimary: true });
  Object.defineProperty(event, 'pointerType', { value: kind });
  root.querySelector(on)?.dispatchEvent(event);
  return event;
}

describe('a thumb', () => {
  it('is followed from where it lands until it is lifted', () => {
    press('pointerdown', '#wall', { x: 10 });
    press('pointermove', '#wall', { x: 30 });
    press('pointerup', '#wall', { x: 30 });
    expect(tell.mock.calls.map(([hand]) => hand)).toEqual([
      { x: 10, y: 5, touch: true },
      { x: 30, y: 5, touch: true },
      null,
    ]);
    expect(tell).toHaveBeenLastCalledWith(null, null, true);
  });

  it('is let go when the browser takes it to scroll', () => {
    press('pointerdown', '#wall');
    press('pointercancel', '#wall');
    expect(tell).toHaveBeenLastCalledWith(null, null, false);
  });

  it.each([
    '#link',
    '#link span',
    '#way',
    '#way b',
    '#way input',
    '#pay',
    '#more',
  ])('on %s is not a hand on the page, however far it slides', (control) => {
    press('pointerdown', control, { x: 10 });
    press('pointermove', control, { x: 40 });
    press('pointerup', control, { x: 40 });
    expect(tell).not.toHaveBeenCalled();
  });

  it.each([
    '#link',
    '#way',
    '#pay',
    '#more',
    '#rest',
    '#wall',
  ])('never stops the click on %s, held or slid', (on) => {
    vi.useFakeTimers();
    press('pointerdown', on, { x: 10 });
    vi.advanceTimersByTime(900);
    press('pointermove', on, { x: 40 });
    press('pointerup', on, { x: 40 });
    expect(press('click', on).defaultPrevented).toBe(false);
    vi.useRealTimers();
  });

  it('may rest on the button that asks for it', () => {
    press('pointerdown', '#rest', { x: 10 });
    expect(tell).toHaveBeenCalledWith(
      { x: 10, y: 5, touch: true },
      root.querySelector('#rest'),
      false
    );
  });

  it('gets no menu when it rests on the page, and its own on a link', () => {
    press('pointerdown', '#wall');
    expect(press('contextmenu', '#wall').defaultPrevented).toBe(true);
    press('pointerup', '#wall');
    press('pointerdown', '#link');
    expect(press('contextmenu', '#link').defaultPrevented).toBe(false);
  });
});

describe('a mouse', () => {
  it('is a hand on the page, and none on a control', () => {
    press('pointermove', '#wall', { x: 10, kind: 'mouse' });
    press('pointermove', '#pay', { x: 20, kind: 'mouse' });
    expect(tell.mock.calls.map(([hand]) => hand)).toEqual([
      { x: 10, y: 5, touch: false },
      null,
    ]);
    // What it points at is told all the same.
    expect(tell.mock.lastCall?.[1]).toBe(root.querySelector('#pay'));
  });
});

it('hears nothing after the page is left', () => {
  life.abort();
  press('pointerdown', '#wall');
  press('pointermove', '#wall', { kind: 'mouse' });
  expect(tell).not.toHaveBeenCalled();
});
