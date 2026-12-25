/**
 * The phone's top bar leaves as the page goes down. Somebody going back up
 * the page by Tab lands on it, so it must be there when they do.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import { drawIn } from './draw-in.svelte';
import TopBar from './TopBar.svelte';

let component: ReturnType<typeof mount> | null = null;
let quiet: (() => void) | null = null;
afterEach(() => {
  quiet?.();
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  scrolledTo(0);
});

const scrolledTo = (y: number) =>
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y });

/** The bar on a page that has been scrolled a screen down. */
function drawnIn(): HTMLElement {
  component = mount(TopBar, {
    target: document.body,
    props: { org: { name: 'MARROW' }, menu: 'menu', open: false, onMenu() {} },
  });
  flushSync();
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    value: 4000,
  });
  quiet = drawIn.listen(() => true);
  scrolledTo(900);
  window.dispatchEvent(new Event('scroll'));
  flushSync();
  const bar = document.querySelector<HTMLElement>('.dr-bar');
  if (!bar) throw new Error('no bar');
  return bar;
}
const howFar = (bar: HTMLElement) =>
  Number(bar.style.getPropertyValue('--p') || 0);

describe('the phone’s top bar', () => {
  it('leaves as the page goes down, and a Tab into it brings it back', () => {
    const bar = drawnIn();
    expect(howFar(bar)).toBe(1);
    const menu = bar.querySelector('button');
    menu?.focus();
    expect(document.activeElement).toBe(menu);
    expect(howFar(bar)).toBe(0);
  });
});
