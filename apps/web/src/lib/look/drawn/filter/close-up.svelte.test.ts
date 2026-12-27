/**
 * That a list drawn again is seen to change. The order Svelte draws in is a
 * browser's own matter (its async mode), so what is tested here is when the
 * places are taken, for which change they are used, and that none are left.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushSync } from '$tests/utils/component-test-utils.svelte';
import { closesUp } from './close-up.svelte';

let host: HTMLElement;
let stop: () => void;
/** What moved, came and faded, in the order it began. */
let seen: string[];
const at = $state({ choice: '?', busy: false, times: 0 });

/** The list as it is now: each line stands under the one before it. */
function draws(...ids: string[]) {
  const kept = new Map(
    [...host.querySelectorAll<HTMLElement>('[data-id]')].map((el) => [
      el.dataset.id,
      el,
    ])
  );
  for (const el of kept.values()) el.remove();
  for (const id of ids) {
    const el = kept.get(id) ?? document.createElement('p');
    el.dataset.id = id;
    host.appendChild(el);
  }
}
function press() {
  host.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}
function chooses(choice: string) {
  at.choice = choice;
  flushSync();
}

beforeEach(() => {
  seen = [];
  Object.assign(at, { choice: '?', busy: false, times: 0 });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const lines = [...document.querySelectorAll('[data-id]')];
      return new DOMRect(0, Math.max(lines.indexOf(this), 0) * 50, 300, 40);
    }
  );
  Element.prototype.animate = function (this: HTMLElement, frames) {
    const moves = JSON.stringify(frames).includes('translate');
    seen.push(
      this.className === 'fl-go'
        ? `fades ${this.children.length}`
        : `${this.dataset.id} ${moves ? 'moves' : 'comes'}`
    );
    return { finished: Promise.resolve() } as unknown as Animation;
  };
  host = document.createElement('div');
  document.body.appendChild(host);
  draws('a', 'b', 'c');
  stop = $effect.root(() => {
    closesUp(
      () => host,
      () => {
        void at.times;
        return at.choice;
      },
      () => at.busy
    );
  });
  flushSync();
});
afterEach(() => {
  stop();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('fades what went, and closes up the rest', () => {
  press();
  draws('b', 'd');
  chooses('?kind=film');
  expect(seen).toEqual(['b moves', 'd comes', 'fades 2']);
});

it('does so at Back too, which is no press', () => {
  dispatchEvent(new PopStateEvent('popstate'));
  draws('c');
  chooses('?kind=film');
  expect(seen).toEqual(['c moves', 'fades 2']);
});

it('keeps the places while the same choice is only said again, as from a sheet', () => {
  press();
  at.times++;
  flushSync();
  draws('b');
  chooses('?kind=film');
  expect(seen).toEqual(['b moves', 'fades 2']);
});

it('uses the places of a press once', () => {
  press();
  draws('b');
  chooses('?kind=film');
  seen = [];
  draws('a', 'b');
  chooses('?');
  expect(seen).toEqual([]);
});

it('leaves none of a press that chose nothing for a change much later', () => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
  press();
  now.mockReturnValue(9000);
  draws('b');
  chooses('?kind=film');
  expect(seen).toEqual([]);
});

it('moves nothing while they type', () => {
  at.busy = true;
  press();
  draws('b');
  chooses('?q=b');
  expect(seen).toEqual([]);
});
