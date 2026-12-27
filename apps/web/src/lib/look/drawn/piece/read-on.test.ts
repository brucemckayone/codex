/** Where a read pressed in Carry on opens, and how its words stay put. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const own = vi.hoisted(() => new Map<string, unknown>());
vi.mock('$lib/collections', () => ({ progressCollection: { state: own } }));

import { keepStill, readOn, takeReadOn } from './read-on';

describe('where it opens', () => {
  beforeEach(() => own.clear());

  it('is where the card said they were, once', () => {
    readOn('a', 0.4);
    expect(takeReadOn('a')).toBe(0.4);
    expect(takeReadOn('a')).toBeNull();
  });

  it('is further on, where this browser has kept a later place', () => {
    own.set('a', { positionSeconds: 60, durationSeconds: 100 });
    readOn('a', 0.4);
    // Its page writes the top as its first place, before this is asked.
    own.set('a', { positionSeconds: 0, durationSeconds: 100 });
    expect(takeReadOn('a')).toBe(0.6);
  });

  it('is the top of any other piece, and the press is forgotten with it', () => {
    readOn('a', 0.4);
    expect(takeReadOn('b')).toBeNull();
    expect(takeReadOn('a')).toBeNull();
  });

  it('is the top of one barely begun, or nearly done', () => {
    readOn('a', 0.01);
    expect(takeReadOn('a')).toBeNull();
    readOn('a', 0.97);
    expect(takeReadOn('a')).toBeNull();
  });
});

describe('what stands over the words is still coming in', () => {
  let laidOut: () => void = () => {};
  const letGo = vi.fn();
  const scrollBy = vi.fn();
  const words = document.createElement('div');
  /** Where the words stand on the page, and how far down the page is. */
  const stand = (top: number, down: number) => {
    Object.defineProperty(window, 'scrollY', {
      value: down,
      configurable: true,
    });
    words.getBoundingClientRect = () => ({ top: top - down }) as DOMRect;
  };
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(told: () => void) {
          laidOut = told;
        }
        observe() {}
        disconnect = letGo;
      }
    );
    window.scrollBy = scrollBy;
    vi.clearAllMocks();
  });
  afterEach(() => vi.unstubAllGlobals());
  const anchors = (does: boolean) =>
    vi.stubGlobal('CSS', { supports: () => does });

  it('Safari: the page goes along, by just as much', () => {
    anchors(false);
    stand(500, 1200);
    const end = keepStill(words);
    stand(590, 1200);
    laidOut();
    expect(scrollBy).toHaveBeenCalledWith({ top: 90, behavior: 'instant' });
    end();
    expect(letGo).toHaveBeenCalled();
  });

  it('not while they are still over the words themselves', () => {
    anchors(false);
    stand(500, 200);
    keepStill(words);
    stand(590, 200);
    laidOut();
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it('any other browser does it itself', () => {
    anchors(true);
    stand(500, 1200);
    laidOut = () => {};
    keepStill(words);
    stand(590, 1200);
    laidOut();
    expect(scrollBy).not.toHaveBeenCalled();
  });
});
