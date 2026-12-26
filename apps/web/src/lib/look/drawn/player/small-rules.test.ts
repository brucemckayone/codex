/**
 * The player's small rules, each alone: what a key asks, what a press on the
 * picture does, and what stands on something before it plays.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Step } from '../piece/step';
import { stepOf } from './far';
import { keyOf } from './keys';
import { twice } from './press';
import { startOf } from './start';

describe('a key', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });
  const ask = (key: string, html = '', more: KeyboardEventInit = {}) => {
    document.body.innerHTML = `<main>${html}</main>`;
    let asked: ReturnType<typeof keyOf> = null;
    const hear = (event: KeyboardEvent) => {
      asked = keyOf(event, document.querySelector('[data-stage]'));
    };
    addEventListener('keydown', hear, { once: true });
    const at = document.querySelector('[data-at]') ?? document.body;
    at.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, ...more })
    );
    return asked;
  };

  it('plays, skips, is silent, fills the screen, goes on', () => {
    expect([...' kjlmftn'].map((key) => ask(key))).toEqual([
      'toggle',
      'toggle',
      'back',
      'on',
      'sound',
      'full',
      'cinema',
      'next',
    ]);
    expect(ask('K')).toBe('toggle');
    expect(ask('x')).toBeNull();
  });

  it('is theirs in a field, in a menu, and under a panel', () => {
    expect(ask('k', '<input data-at>')).toBeNull();
    expect(ask('k', '<div contenteditable="true" data-at></div>')).toBeNull();
    expect(ask('k', '<ul role="menu"><li data-at></li></ul>')).toBeNull();
    expect(ask('k', '<div role="dialog"></div>')).toBeNull();
    expect(ask('k', '<div role="alertdialog"></div>')).toBeNull();
    // The player's own sliders are no field.
    expect(ask('k', '<input type="range" data-at>')).toBe('toggle');
  });

  it('is the player’s when the panel is not over it', () => {
    // Search keeps its screen in the page, unseen.
    expect(ask('k', '<div role="dialog" hidden></div>')).toBe('toggle');
    expect(ask('k', '<div hidden><p role="dialog"></p></div>')).toBe('toggle');
    // On a phone a piece is open in a sheet, and its stage stands in that.
    const sheet = '<div role="dialog"><i data-stage><b data-at></b></i></div>';
    expect(ask('k', sheet)).toBe('toggle');
    expect(ask('k', `${sheet}<div role="dialog"></div>`)).toBeNull();
  });

  it('the arrows go fifteen seconds from the stage, and are a row’s anywhere else', () => {
    const stage = (inside: string, beside = '') =>
      `<div data-stage tabindex="-1">${inside}</div>${beside}`;
    expect(ask('ArrowLeft', stage('<button data-at></button>'))).toBe('back');
    expect(ask('ArrowRight', stage('<button data-at></button>'))).toBe('on');
    expect(ask('ArrowRight', '<div data-stage data-at></div>')).toBe('on');
    // How loud, and the line, are sliders: they answer by themselves.
    expect(ask('ArrowRight', stage('<input type="range" data-at>'))).toBeNull();
    expect(ask('ArrowRight', stage('', '<ul data-at></ul>'))).toBeNull();
    expect(ask('ArrowRight', stage(''))).toBeNull();
    expect(ask('ArrowDown', stage('<button data-at></button>'))).toBeNull();
  });

  it('leaves Space to a button that has the focus, and a shortcut to the browser', () => {
    expect(ask(' ', '<button data-at></button>')).toBeNull();
    expect(ask('k', '<button data-at></button>')).toBe('toggle');
    expect(ask('l', '', { metaKey: true })).toBeNull();
    expect(ask('f', '', { ctrlKey: true })).toBeNull();
  });
});

it('the arrows go fifteen seconds on the line, and a page a minute', () => {
  expect(['ArrowLeft', 'ArrowUp', 'PageDown', 'a'].map(stepOf)).toEqual([
    -15,
    15,
    -60,
    null,
  ]);
});

describe('a press on the picture', () => {
  const once = vi.fn();
  const both = vi.fn();
  let box: HTMLDivElement;
  let press: ReturnType<typeof twice>;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    box = document.createElement('div');
    box.getBoundingClientRect = () => new DOMRect(0, 0, 400, 200);
    press = twice({ once, twice: both });
    box.onpointerdown = press.onpointerdown;
    box.onclick = press.onclick;
  });
  afterEach(() => vi.useRealTimers());
  const at = (x: number, when: number, pointerType = 'touch') => {
    const down = new MouseEvent('pointerdown');
    Object.defineProperty(down, 'pointerType', { value: pointerType });
    box.dispatchEvent(down);
    const click = new MouseEvent('click', { clientX: x });
    Object.defineProperty(click, 'timeStamp', { value: when });
    box.dispatchEvent(click);
  };

  it('of a mouse is done at once', () => {
    at(10, 0, 'mouse');
    expect(once.mock.calls).toEqual([[false]]);
  });

  it('of a finger waits a moment for the second', () => {
    at(10, 0);
    expect(once).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    expect(once.mock.calls).toEqual([[true]]);
  });

  it('twice at one side goes that way, and is nothing else', () => {
    at(10, 0);
    at(40, 200);
    at(390, 1000);
    at(350, 1200);
    vi.advanceTimersByTime(1000);
    expect(both.mock.calls).toEqual([['back'], ['on']]);
    expect(once).not.toHaveBeenCalled();
  });

  it('at two sides, or slowly, is two presses', () => {
    at(10, 0);
    at(390, 100);
    vi.advanceTimersByTime(300);
    at(390, 700);
    vi.advanceTimersByTime(300);
    expect(both).not.toHaveBeenCalled();
    expect(once).toHaveBeenCalledTimes(2);
  });
});

describe('before it plays', () => {
  const step = (over: Partial<Step>): Step => ({
    main: { words: 'Play', act: 'play' },
    second: null,
    line: 'It is yours.',
    ...over,
  });

  it('says the piece’s own next step, and does what it says', () => {
    expect(startOf(step({}), 480)).toEqual({
      words: 'Play',
      line: 'It is yours.',
      fromStart: false,
      again: null,
      after: null,
    });
    const begun = startOf(
      step({
        main: { words: 'Carry on from 8:00', act: 'play' },
        second: { words: 'Start again', act: 'again' },
      }),
      480
    );
    expect(begun).toMatchObject({ fromStart: false, again: 'Start again' });
    const done = startOf(
      step({
        main: { words: 'Play it again', act: 'again' },
        second: { words: 'Next: Two', href: '/content/two' },
      }),
      null
    );
    expect(done).toMatchObject({
      fromStart: true,
      again: null,
      after: { href: '/content/two' },
    });
  });

  it('has words of its own where there is no step', () => {
    expect(startOf(null, null)).toMatchObject({ words: 'Play', again: null });
    expect(startOf(undefined, 480)).toMatchObject({
      words: 'Carry on from 8:00',
      again: 'Start again',
    });
    expect(startOf(null, 480, false).again).toBeNull();
  });
});
