/**
 * What becomes itself when a part lands (Codex-4mxee.10.18 step 6,
 * `arrive.ts`). Two rules the owner's pops came from (2026-12-19: "some of
 * the content ... are loading in right away they are not fading in"):
 *
 * - a card landing on a card's frame used to have only its picture and words
 *   marked, so its own frame (the thumb's dark fill) appeared at once; what
 *   fills a block's box now becomes itself as a whole;
 * - a part read on its own (`part()`, `Awaits`) brings in what lands where no
 *   shape stood, from nothing, unless it is in in the frame it was asked for,
 *   or waited as itself.
 *
 * jsdom lays nothing out, so each box is given; a frame's pass (the
 * ResizeObserver's turn) is run by hand.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arrive, part, type Stood } from './arrive';

const boxes = new WeakMap<Element, DOMRect>();
const at = (el: Element | null, x: number, y: number, w: number, h: number) => {
  if (el) boxes.set(el, new DOMRect(x, y, w, h));
};
let passes: (() => void)[] = [];
/** The frame's pass: what arrive() reads once the page is laid out. */
const frame = () => {
  const due = passes;
  passes = [];
  for (const pass of due) pass();
};

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      return boxes.get(this) ?? new DOMRect(0, 0, 0, 0);
    }
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly report: () => void) {}
      observe() {
        passes.push(this.report);
      }
      unobserve() {}
      disconnect() {}
    }
  );
  vi.stubGlobal(
    'Animation',
    class {
      finished = new Promise<void>(() => undefined);
      play() {}
    }
  );
  vi.stubGlobal('KeyframeEffect', class {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  passes = [];
  document.body.innerHTML = '';
});

const block = (x: number, y: number, w: number, h: number): Stood => ({
  box: new DOMRect(x, y, w, h),
  at: 0.7,
  time: null,
  words: false,
  span: 600,
});

describe('arrive', () => {
  it('lets a card that fills its frame’s shape become itself as a whole, its frame with it', () => {
    document.body.innerHTML =
      '<section><ul><li><div class="thumb"><img alt=""></div><h3>A film</h3></li></ul></section>';
    const section = document.querySelector('section');
    at(section, 0, 0, 800, 300);
    at(document.querySelector('ul'), 0, 0, 800, 300);
    at(document.querySelector('li'), 0, 0, 200, 300);
    at(document.querySelector('.thumb'), 0, 0, 200, 200);
    at(document.querySelector('img'), 0, 0, 200, 200);
    at(document.querySelector('h3'), 0, 210, 200, 20);
    arrive(section, [block(0, 0, 200, 300)]);
    frame();
    expect(document.querySelector('li')?.dataset.arrive).toBe('ink');
    // its insides come with it, unmarked
    expect(document.querySelector('img')?.dataset.arrive).toBeUndefined();
    expect(document.querySelector('h3')?.dataset.arrive).toBeUndefined();
  });

  it('still lets words that land on a line of words condense, and never a whole block over them', () => {
    document.body.innerHTML = '<section><p>Words</p></section>';
    const section = document.querySelector('section');
    at(section, 0, 0, 400, 20);
    at(document.querySelector('p'), 0, 0, 400, 20);
    arrive(section, [{ ...block(0, 0, 400, 20), words: true }]);
    frame();
    expect(section?.dataset.arrive).toBeUndefined();
    expect(document.querySelector('p')?.dataset.arrive).toBe('words');
  });
});

describe('part', () => {
  const root = () => {
    document.body.innerHTML =
      '<div class="awaits" style="--duration-slow: 300ms"></div>';
    return document.querySelector<HTMLElement>('.awaits') as HTMLElement;
  };
  const write = (into: HTMLElement) => () => {
    into.innerHTML = '<section><p>In</p></section>';
    at(into.querySelector('section'), 0, 100, 600, 200);
    at(into.querySelector('p'), 0, 100, 600, 20);
  };

  it('brings in a part that lands late where no shape was seen, from nothing, as a whole', async () => {
    const into = root();
    part(into, true, write(into));
    await Promise.resolve();
    frame();
    expect(into.querySelector('section')?.dataset.arrive).toBe('ink');
  });

  it('leaves a part in within the frame it was asked for simply there', async () => {
    const into = root();
    part(into, false, write(into));
    await Promise.resolve();
    frame();
    expect(into.querySelector('[data-arrive]')).toBeNull();
  });

  it('lands parts that are in together at once: every one read before any is written', async () => {
    document.body.innerHTML =
      '<div class="awaits" id="a"><i class="skeleton"></i></div><div class="awaits" id="b"><i class="skeleton"></i></div>';
    const a = document.getElementById('a') as HTMLElement;
    const b = document.getElementById('b') as HTMLElement;
    const order: string[] = [];
    const style = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => {
      order.push(`read ${(el.closest('.awaits') as HTMLElement | null)?.id}`);
      return style(el);
    });
    part(a, true, () => order.push('write a'));
    part(b, true, () => order.push('write b'));
    expect(order).toEqual([]);
    await Promise.resolve();
    expect(order.indexOf('write a')).toBeGreaterThan(
      order.lastIndexOf('read b')
    );
  });

  it('changes a part that waited as itself (no shape) in place', async () => {
    const into = root();
    into.innerHTML = '<button type="button">Open</button>';
    part(into, true, write(into));
    await Promise.resolve();
    frame();
    expect(into.querySelector('[data-arrive]')).toBeNull();
  });
});
