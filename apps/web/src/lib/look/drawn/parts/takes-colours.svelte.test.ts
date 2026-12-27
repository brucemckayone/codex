/**
 * A portal's drawing takes its colours where it is pointed at. What it looks
 * like is a browser's to say; here is when it happens, what is asked for and
 * when, and that the drawing is as it was wherever it does not.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const less = vi.hoisted(() => ({ reducedMotion: vi.fn(() => false) }));
vi.mock('$lib/motion/view-transition', () => less);
const { default: Engraving } = await import('./Engraving.svelte');

const COVER = 'http://cdn.test/cover/md.webp';
const engraving = {
  paper: 'http://cdn.test/cover/ink-paper.webp',
  dark: 'http://cdn.test/cover/ink-dark.webp',
};

/** The drawing, asked for as a mask asks. */
const LINES = `${engraving.dark} as a mask`;

/** Every photograph that was asked for, and whether it can be read. */
let asked: string[] = [];
let unreadable: string | null = null;
let component: ReturnType<typeof mount> | null = null;
let host: HTMLElement;

function draw(tag = 'a', props: Record<string, unknown> = {}) {
  host = document.body.appendChild(document.createElement(tag));
  if (tag === 'a') host.setAttribute('href', '/journeys/bone-deep');
  component = mount(Engraving, {
    target: host,
    props: { engraving, cover: COVER, on: 'dark', ...props },
  });
  flushSync();
  for (const img of host.querySelectorAll('img')) {
    // Drawn 300 by 200, from a file of 960 by 640.
    for (const [name, value] of Object.entries({
      offsetWidth: 300,
      offsetHeight: 200,
      naturalWidth: 960,
      naturalHeight: 640,
    })) {
      Object.defineProperty(img, name, { value, configurable: true });
    }
    img.getBoundingClientRect = () => new DOMRect(0, 0, 300, 200);
  }
}
function drop() {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
}
const colours = () => host.querySelector<HTMLElement>('[data-its-colours]');
const reach = () => colours()?.style.getPropertyValue('--its-reach');
async function point(x = 60, y = 50, pointerType = 'mouse') {
  const event = new MouseEvent('pointermove', {
    clientX: x,
    clientY: y,
    bubbles: true,
  });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  host.dispatchEvent(event);
  await vi.waitFor(() => {});
  await Promise.resolve();
}

beforeEach(() => {
  asked = [];
  unreadable = null;
  less.reducedMotion.mockReturnValue(false);
  vi.stubGlobal('CSS', { supports: () => true, registerProperty: vi.fn() });
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 400;
      naturalHeight = 300;
      crossOrigin: string | null = null;
      #src = '';
      get src() {
        return this.#src;
      }
      set src(url: string) {
        this.#src = url;
        asked.push(this.crossOrigin ? `${url} as a mask` : url);
      }
      decode = async () => {
        if (this.#src !== unreadable) return;
        throw new Error('not there, or not to be read from here');
      };
    }
  );
});
afterEach(() => {
  drop();
  vi.unstubAllGlobals();
});

describe('a portal’s drawing', () => {
  it('asks for its colours when it is first pointed at, and once', async () => {
    draw();
    expect(asked).toEqual([]);
    expect(colours()).toBeNull();
    await point();
    await point(80, 60);
    expect(asked).toEqual([COVER, LINES]);
    expect(host.querySelectorAll('[data-its-colours]')).toHaveLength(1);
  });

  it('has them where it is pointed at, and lets them go', async () => {
    draw();
    await point(60, 50);
    expect(colours()?.style.getPropertyValue('--its-x')).toBe('60px');
    expect(colours()?.style.getPropertyValue('--its-y')).toBe('50px');
    expect(reach()).toBe('13rem');
    expect(colours()?.style.opacity).toBe('1');
    host.dispatchEvent(new Event('pointerleave'));
    expect(reach()).toBe('0px');
    expect(colours()?.style.opacity).toBe('0');
  });

  it('has them no further than a third of a narrow window', async () => {
    vi.stubGlobal('innerWidth', 500);
    draw();
    await point();
    expect(reach()).toBe('34vw');
  });

  it('is left as it was when they went before its colours came', async () => {
    draw();
    const coming = point();
    host.dispatchEvent(new Event('pointerleave'));
    await coming;
    await vi.waitFor(() => expect(colours()).not.toBeNull());
    expect(colours()?.style.opacity).toBe('0');
  });

  it('has all of them when the keyboard is on it', async () => {
    draw();
    vi.spyOn(host, 'matches').mockReturnValue(true);
    host.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await vi.waitFor(() => expect(reach()).toBe('110rem'));
    host.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(reach()).toBe('0px');
  });

  it('moves nothing for somebody who asked for less movement', async () => {
    less.reducedMotion.mockReturnValue(true);
    draw();
    await point();
    expect(colours()?.style.transition).toContain('none');
    expect(colours()?.style.opacity).toBe('1');
  });

  it.each([
    ['a finger', () => point(60, 50, 'touch'), 'a', {}],
    ['a drawing that leads nowhere', () => point(), 'div', {}],
    ['a portal with no cover', () => point(), 'a', { cover: null }],
  ])('stays as it is for %s', async (_, pointed, tag, props) => {
    draw(tag as string, props as Record<string, unknown>);
    await (pointed as () => Promise<void>)();
    expect(asked).toEqual([]);
    expect(colours()).toBeNull();
  });

  it('stays as it is where its colours cannot be read, or not be cut to its lines', async () => {
    unreadable = COVER;
    draw();
    await point();
    expect(asked).toEqual([COVER, LINES]);
    expect(colours()).toBeNull();
    drop();
    asked = [];
    vi.stubGlobal('CSS', { supports: () => false });
    draw();
    await point();
    expect(asked).toEqual([]);
  });

  it('never lays the bare photograph where its lines may not be read', async () => {
    unreadable = engraving.dark;
    draw();
    await point();
    await point(80, 60);
    expect(asked).toEqual([COVER, LINES]);
    expect(colours()).toBeNull();
  });

  it('takes them along when it goes', async () => {
    draw();
    await point();
    const stood = colours();
    expect(stood?.isConnected).toBe(true);
    if (component) unmount(component);
    component = null;
    expect(stood?.isConnected).toBe(false);
  });
});
