/**
 * Writing the name on the page: what is typed and what is told, and what the
 * page around it does meanwhile. Where the cursor stands is `title-ink.test.ts`.
 */
import { tick } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import WriteName from './WriteName.svelte';

let component: (ReturnType<typeof mount> & { write(): void }) | null = null;
let hover = true;
vi.stubGlobal('matchMedia', (query: string) => ({
  matches: query === '(hover: none)' ? !hover : false,
  addEventListener: () => {},
  removeEventListener: () => {},
}));
// This DOM sets no type, so it has no boxes to give.
Range.prototype.getClientRects = (() => []) as never;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  hover = true;
});

function write(title = '') {
  document.body.innerHTML = `<main><h1>${title || 'What is it called?'}</h1><p>A line</p><a href="/x">Go</a></main>`;
  const props = $state({
    title,
    asks: 'What is it called?',
    ontype: vi.fn((next: string) => {
      props.title = next;
    }),
    ondone: vi.fn(),
  });
  component = mount(WriteName, { target: document.body, props }) as never;
  flushSync();
  return props;
}
const box = () => document.querySelector('textarea') as HTMLTextAreaElement;
function type(words: string) {
  box().value = words;
  box().dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}
const key = (init: KeyboardEventInit) => {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  box().dispatchEvent(event);
  return event;
};
const html = document.documentElement;

describe('the name', () => {
  it('is asked for by name, and told at each letter', () => {
    const props = write();
    expect(box().getAttribute('aria-label')).toBe('What is it called?');
    expect(html.hasAttribute('data-name-asked')).toBe(true);
    type('Ash');
    expect(props.ontype).toHaveBeenLastCalledWith('Ash');
    expect(html.hasAttribute('data-name-asked')).toBe(false);
    type('');
    expect(html.hasAttribute('data-name-asked')).toBe(true);
  });

  it('is one line, whatever was pasted, and has room for 80 letters', () => {
    const props = write();
    type('Quiet\n  water\r\nat night');
    expect(props.ontype).toHaveBeenLastCalledWith('Quiet water at night');
    expect(box().value).toBe('Quiet water at night');
    expect(box().maxLength).toBe(80);
  });

  it('is done with Enter, but not with the Enter that ends a composed word', () => {
    const props = write('Ash');
    key({ key: 'Enter', isComposing: true });
    expect(props.ondone).not.toHaveBeenCalled();
    expect(key({ key: 'Enter' }).defaultPrevented).toBe(true);
    expect(props.ondone).toHaveBeenCalledTimes(1);
  });
});

describe('the cursor', () => {
  it('goes into it when asked, at the end', () => {
    write('Ash');
    component?.write();
    expect(document.activeElement).toBe(box());
    expect(box().selectionStart).toBe(3);
  });

  it('waits for a press on a phone, whose keyboard would stay shut', () => {
    hover = false;
    write('Ash');
    component?.write();
    expect(document.activeElement).not.toBe(box());
    // Anywhere on the page.
    const over = box().parentElement as HTMLElement;
    const press = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
    });
    over.dispatchEvent(press);
    expect(document.activeElement).toBe(box());
    expect(press.defaultPrevented).toBe(true);
  });
});

/*
 * It stands on the words before anybody has come, so somebody who comes by the
 * Tab key is shown the whole text (`by-key`). The browser's own part of a Tab
 * is `focus()`, which is all this DOM knows of it.
 */
describe('who came by the Tab key', () => {
  const ring = () => {
    flushSync();
    return box().classList.contains('by-key');
  };
  const press = () =>
    box().parentElement?.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    );

  it('is shown where they are, until they press or go', () => {
    write('Ash');
    expect(ring()).toBe(false);
    box().focus();
    expect(ring()).toBe(true);
    type('Ash tree');
    expect(ring()).toBe(true);
    press();
    expect(ring()).toBe(false);
    box().blur();
    box().focus();
    expect(ring()).toBe(true);
    box().blur();
    expect(ring()).toBe(false);
  });

  it('is so from the window around it, where only the key’s end is heard', () => {
    write('Ash');
    component?.write();
    expect(ring()).toBe(false);
    const up = (key: string) =>
      box().dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    up('s');
    expect(ring()).toBe(false);
    up('Tab');
    expect(ring()).toBe(true);
  });

  it('is by the letters, whole in the window, and not by the page’s box for them', async () => {
    // Each letter 10 wide and 20 high, from the very corner.
    Range.prototype.getClientRects = function (this: Range) {
      return [new DOMRect(this.startOffset * 10, 0, 10, 20)];
    } as never;
    write('Ash');
    const h1 = document.querySelector('h1') as HTMLElement;
    h1.getBoundingClientRect = () => new DOMRect(0, 0, 1381, 547);
    const at = async () => {
      await vi.waitFor(() => expect(box().style.width).not.toBe('0px'));
      await new Promise((done) => setTimeout(done, 50));
      flushSync();
      const { left, top, width, height } = box().style;
      return [left, top, width, height];
    };
    press();
    expect(await at()).toEqual(['0px', '0px', '1381px', '547px']);
    box().blur();
    box().focus();
    expect(await at()).toEqual(['2px', '2px', '36px', '26px']);
    Range.prototype.getClientRects = (() => []) as never;
  });

  it('isn’t whoever pressed, nor whoever comes back to this window', () => {
    write('Ash');
    press();
    expect(document.activeElement).toBe(box());
    expect(ring()).toBe(false);
    // A window that goes behind takes the focus and leaves the place.
    box().dispatchEvent(new FocusEvent('blur'));
    box().dispatchEvent(new FocusEvent('focus'));
    expect(ring()).toBe(false);
  });
});

describe('the rest of the page', () => {
  const hushed = () =>
    [...document.querySelectorAll('[data-hush]')].map((e) => e.textContent);

  it('waits, also what comes later, and is given back', async () => {
    write('Ash');
    expect(html.hasAttribute('data-naming')).toBe(true);
    expect(hushed()).toEqual(['A line', 'Go']);
    const late = document.createElement('p');
    late.textContent = 'Later';
    document.querySelector('main')?.appendChild(late);
    await tick();
    await Promise.resolve();
    expect(hushed()).toContain('Later');
    if (component) unmount(component);
    component = null;
    expect(html.hasAttribute('data-naming')).toBe(false);
    expect(hushed()).toEqual([]);
  });
});
