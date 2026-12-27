/** The page beside the work: what it loads and when, its sizes, and a page that never opens. */
import { createRawSnippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const line = vi.hoisted(() => ({
  show: vi.fn(),
  go: vi.fn(),
  write: vi.fn(),
  lost: vi.fn(),
  stop: vi.fn(),
}));
const wire = vi.hoisted(() => ({ hear: (_: object) => {} }));
vi.mock('$lib/portal-maker/page-talk', async (original) => ({
  ...(await original<typeof import('$lib/portal-maker/page-talk')>()),
  talkToPage: (_: unknown, hear: (message: object) => void) => {
    wire.hear = hear;
    return line;
  },
}));

import PageBeside from './PageBeside.svelte';

let component: ReturnType<typeof mount> | null = null;
let room = { w: 400, h: 800 };
beforeEach(() => {
  vi.useFakeTimers();
  room = { w: 400, h: 800 };
  for (const [name, side] of [
    ['clientWidth', 'w'],
    ['clientHeight', 'h'],
  ] as const)
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get: () => room[side],
    });
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
  Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
  vi.useRealTimers();
  vi.clearAllMocks();
});

const PORTAL = { page: 'through', input: {}, asks: null };
function show(over: Record<string, unknown> = {}) {
  const on = { onpressed: vi.fn(), ontyped: vi.fn(), ondone: vi.fn() };
  component = mount(PageBeside, {
    target: document.body,
    props: { portal: PORTAL, ...on, ...over } as never,
  });
  flushSync();
  return on;
}
const frame = () => document.querySelector('iframe');
const says = (message: object) => {
  wire.hear(message);
  flushSync();
};
const press = (words: string) => {
  [...document.querySelectorAll('button')]
    .find((b) => b.textContent?.includes(words))
    ?.click();
  flushSync();
};

describe('the page', () => {
  it('is the one this portal uses, given the draft', () => {
    show();
    expect(frame()?.getAttribute('src')).toBe(
      '/brand-preview/portal?page=through'
    );
    expect(line.show).toHaveBeenCalledWith(PORTAL);
  });

  it('loads nothing while it is not on screen', () => {
    room = { w: 0, h: 0 };
    show();
    expect(frame()).toBeNull();
    vi.advanceTimersByTime(60_000);
    flushSync();
    // It was never asked for, so it is not lost.
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });

  it('is a phone or a desktop at its true width, made small enough to fit', () => {
    show();
    expect(frame()?.style.width).toBe('390px');
    expect(frame()?.style.transform).toBe('');
    press('Desktop');
    expect(frame()?.style.width).toBe('1200px');
    expect(frame()?.style.transform).toBe('scale(0.3333333333333333)');
    expect(frame()?.style.height).toBe('2400px');
  });

  it('is the screen itself on a phone, when it is all there is', () => {
    room = { w: 390, h: 640 };
    show({ whole: true, start: 'desktop' });
    expect(frame()?.style.width).toBe('390px');
    expect(frame()?.style.height).toBe('640px');
    expect(document.querySelector('[role="group"]')).toBeNull();
  });

  it('is as wide as the phone it is opened on, with no other size to choose', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    room = { w: 430, h: 700 };
    show();
    expect(frame()?.style.width).toBe('430px');
    expect(document.querySelector('[role="group"]')).toBeNull();
    vi.unstubAllGlobals();
  });

  it('says what the part in view is called, and tells when it is another', () => {
    const onat = vi.fn();
    show({ place: 'The opening', onat });
    expect(document.querySelector('.beside__top p')?.textContent).toBe(
      'The opening'
    );
    says({ say: 'at', part: 'stage-2' });
    expect(onat).toHaveBeenCalledWith('stage-2');
  });

  it('passes on what is pressed and written there', () => {
    const on = show();
    says({ say: 'pressed', part: 'price' });
    says({ say: 'typed', title: 'Ash' });
    says({ say: 'done' });
    expect(on.onpressed).toHaveBeenCalledWith('price');
    expect(on.ontyped).toHaveBeenCalledWith('Ash');
    expect(on.ondone).toHaveBeenCalledTimes(1);
  });
});

describe('a page that doesn’t open', () => {
  const alert = () => document.querySelector('[role="alert"]')?.textContent;

  it('says so, says what is kept, and can be tried again', () => {
    show();
    const first = frame();
    vi.advanceTimersByTime(11_999);
    flushSync();
    expect(alert()).toBeUndefined();
    vi.advanceTimersByTime(1);
    flushSync();
    expect(alert()).toContain('still saved');
    press('Try again');
    expect(alert()).toBeUndefined();
    expect(line.lost).toHaveBeenCalled();
    expect(frame()).not.toBe(first);
    // And it is given its time again.
    vi.advanceTimersByTime(12_000);
    flushSync();
    expect(alert()).toContain('The page didn’t open.');
  });

  it('does not say that anything is saved where nothing is, and gives something else to do', () => {
    show({
      kept: false,
      instead: createRawSnippet(() => ({
        render: () => '<label>Name</label>',
      })),
    });
    vi.advanceTimersByTime(12_000);
    flushSync();
    expect(alert()).not.toContain('saved');
    expect(alert()).toContain('Name');
  });

  it('is not said of one that opened, however long ago', () => {
    show();
    vi.advanceTimersByTime(1000);
    says({ say: 'ready' });
    vi.advanceTimersByTime(60_000);
    flushSync();
    expect(alert()).toBeUndefined();
  });

  it('is there after all when it comes late', () => {
    show();
    vi.advanceTimersByTime(12_000);
    flushSync();
    says({ say: 'ready' });
    expect(alert()).toBeUndefined();
    expect(frame()?.hasAttribute('data-wait')).toBe(false);
    vi.advanceTimersByTime(60_000);
    flushSync();
    expect(alert()).toBeUndefined();
  });
});
