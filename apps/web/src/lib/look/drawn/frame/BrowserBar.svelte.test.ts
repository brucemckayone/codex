/**
 * The browser's own bar goes with the ground of the page, in a space with the
 * look and nowhere else.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import BrowserBar from './BrowserBar.svelte';

let component: ReturnType<typeof mount> | null = null;
let laidOut: (() => void)[] = [];
beforeEach(() => {
  laidOut = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(then: () => void) {
        laidOut.push(then);
      }
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  document.documentElement.removeAttribute('data-theme');
  vi.unstubAllGlobals();
});

/** The layout, on the ground its page and its theme give it. */
function stand(attributes: string, ground: string) {
  document.body.innerHTML = `<div class="org-layout" ${attributes} style="--color-background: ${ground}"></div>`;
  component = mount(BrowserBar, { target: document.body });
  flushSync();
}
const layout = () => document.querySelector('.org-layout') as HTMLElement;
async function layOut() {
  // What was changed is heard first.
  await Promise.resolve();
  for (const then of laidOut.splice(0)) then();
  flushSync();
}
const said = () =>
  [...document.head.querySelectorAll('meta[name="theme-color"]')].map((meta) =>
    meta.getAttribute('content')
  );

it('says the page’s ground, once, and follows it to the dark and back', async () => {
  stand('data-look="drawn"', '#f4e8d2');
  // Not before the layout: asked then, it would make one.
  expect(said()).toEqual([]);
  await layOut();
  expect(said()).toEqual(['#f4e8d2']);

  layout().style.setProperty('--color-background', '#1a0304');
  layout().dataset.ground = 'dark';
  await layOut();
  expect(said()).toEqual(['#1a0304']);

  layout().style.setProperty('--color-background', '#f4e8d2');
  delete layout().dataset.ground;
  await layOut();
  expect(said()).toEqual(['#f4e8d2']);
});

it('follows the theme', async () => {
  stand('data-look="drawn"', '#f4e8d2');
  await layOut();
  layout().style.setProperty('--color-background', '#1a0304');
  document.documentElement.setAttribute('data-theme', 'dark');
  await layOut();
  expect(said()).toEqual(['#1a0304']);
});

it('takes its word back as the frame goes', async () => {
  stand('data-look="drawn"', '#f4e8d2');
  await layOut();
  if (component) unmount(component);
  component = null;
  flushSync();
  expect(said()).toEqual([]);
});

it('leaves the head of a space without the look as it is', async () => {
  const before = document.head.innerHTML;
  stand('', '#ffffff');
  await layOut();
  expect(said()).toEqual([]);
  expect(document.head.innerHTML.replace(/<!--.*?-->/g, '')).toBe(
    before.replace(/<!--.*?-->/g, '')
  );
});
