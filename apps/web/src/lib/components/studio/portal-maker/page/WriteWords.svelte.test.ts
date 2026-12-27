/**
 * Writing on the page: a press leads into the text it is on, what is typed is
 * told of that text, and the cursor's comings and goings. Which place in a
 * document a mark is, is `page-writing.test.ts`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PageWords } from '$lib/portal-maker/page-writing';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import WriteWords from './WriteWords.svelte';

// This DOM sets no type, so it has no boxes to give.
Range.prototype.getClientRects = (() => []) as never;

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const word = (text: string, over = {}) => ({
  text,
  label: `The ${text}`,
  ask: 'What is it?',
  limit: 90,
  lines: false,
  ...over,
});
function open() {
  document.body.innerHTML = `<main><h1>Ash</h1><p data-word="line">A line</p>
    <p data-word="faq.1.answer">A year</p><p id="ours">Questions</p></main>`;
  const props = $state({
    words: {
      title: word('Ash'),
      line: word('A line'),
      'faq.1.answer': word('A year', { lines: true }),
    } as PageWords,
    onwriting: vi.fn(),
    onwrote: vi.fn(),
  });
  component = mount(WriteWords, { target: document.body, props });
  flushSync();
  return props;
}
const box = () => document.querySelector('textarea') as HTMLTextAreaElement;
const press = (on: string, init: MouseEventInit = {}) => {
  const event = new MouseEvent('mousedown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  document.querySelector(on)?.dispatchEvent(event);
  return event;
};
const type = (text: string) => {
  box().value = text;
  box().dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
};
const key = (name: string) => {
  const event = new KeyboardEvent('keydown', {
    key: name,
    bubbles: true,
    cancelable: true,
  });
  box().dispatchEvent(event);
  flushSync();
  return event;
};

describe('a press on a text', () => {
  it('puts the cursor in it before the press is over, with its words and its name', () => {
    const props = open();
    const event = press('[data-word="line"]');
    // Not a moment later: a phone's keyboard would stay shut.
    expect(document.activeElement).toBe(box());
    expect(box().value).toBe('A line');
    expect(box().getAttribute('aria-label')).toBe('The A line');
    expect(event.defaultPrevented).toBe(true);
    expect(props.onwriting).toHaveBeenLastCalledWith(
      'line',
      document.querySelector('[data-word="line"]')
    );
  });

  it('is told of that text at each letter, and of the next one after another press', () => {
    const props = open();
    press('[data-word="line"]');
    type('A line, longer');
    expect(props.onwrote).toHaveBeenLastCalledWith('line', 'A line, longer');
    press('h1');
    expect(document.activeElement).toBe(box());
    expect(box().value).toBe('Ash');
    type('Ashes');
    expect(props.onwrote).toHaveBeenLastCalledWith('title', 'Ashes');
    expect(props.onwriting.mock.calls.map(([said]) => said)).toEqual([
      null,
      'line',
      null,
      'title',
    ]);
  });

  it('is nothing on what is ours, or with another button', () => {
    const props = open();
    expect(press('#ours').defaultPrevented).toBe(false);
    expect(press('h1', { button: 2 }).defaultPrevented).toBe(false);
    expect(document.activeElement).not.toBe(box());
    expect(props.onwriting.mock.calls).toEqual([[null, null]]);
  });
});

describe('while it is written', () => {
  it('an older answer from the maker takes no letter back, and afterwards theirs counts', () => {
    const props = open();
    press('[data-word="line"]');
    type('A li');
    props.words = { ...props.words, line: word('A lin') };
    flushSync();
    expect(box().value).toBe('A li');
    // The hand is at the maker now, in the box of the same text.
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    props.words = { ...props.words, line: word('Said there') };
    flushSync();
    expect(box().value).toBe('Said there');
  });

  it('Enter ends it, or begins a line where there may be several; Escape ends it', () => {
    const props = open();
    press('[data-word="faq.1.answer"]');
    expect(key('Enter').defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(box());
    key('Escape');
    expect(document.activeElement).not.toBe(box());
    press('[data-word="line"]');
    expect(key('Enter').defaultPrevented).toBe(true);
    expect(document.activeElement).not.toBe(box());
    expect(props.onwriting).toHaveBeenLastCalledWith(null, null);
  });

  it('a window that comes to the front takes the cursor from nobody', () => {
    const props = open();
    press('[data-word="line"]');
    // The browser says so to the box and to the window, and keeps it chosen.
    box().dispatchEvent(new FocusEvent('blur'));
    window.dispatchEvent(new Event('blur'));
    flushSync();
    expect(document.querySelector('.words--away')).not.toBeNull();
    type('A line, after');
    expect(props.onwrote).toHaveBeenLastCalledWith('line', 'A line, after');
    window.dispatchEvent(new Event('focus'));
    flushSync();
    expect(document.querySelector('.words--away')).toBeNull();
  });
});

describe('with no text pressed', () => {
  it('its box is out of the way of the Tab key and of a screen reader', () => {
    open();
    const away = () => [box().tabIndex, box().getAttribute('aria-hidden')];
    expect(away()).toEqual([-1, 'true']);
    press('h1');
    expect(away()).toEqual([0, null]);
    key('Escape');
    expect(away()).toEqual([-1, 'true']);
  });

  it('says so as it starts, and marks the page while it is there', () => {
    const props = open();
    expect(props.onwriting).toHaveBeenCalledWith(null, null);
    expect(document.documentElement.hasAttribute('data-writes')).toBe(true);
    if (component) unmount(component);
    component = null;
    expect(document.documentElement.hasAttribute('data-writes')).toBe(false);
  });
});
