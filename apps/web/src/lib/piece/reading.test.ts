import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const updateLocalProgress = vi.hoisted(() => vi.fn());
vi.mock('$lib/collections/progress', () => ({ updateLocalProgress }));

import { keepReadingPlace, readSoFar, readTo, underATitle } from './reading';

describe('how far through a read somebody is', () => {
  it('is the share of the text that has gone past the top', () => {
    const at = (top: number) => readSoFar({ top, height: 3000 }, 1000);
    expect(at(400)).toBe(0);
    expect(at(0)).toBe(0);
    expect(at(-500)).toBe(0.25);
    expect(at(-2000)).toBe(1);
    // Past its end, and on into the rest of the page.
    expect(at(-4000)).toBe(1);
  });

  it('has a way back: put there again, it is as far as it was', () => {
    for (const far of [0.1, 0.42, 0.9]) {
      const top = -readTo({ height: 3000 }, 1000, far);
      expect(readSoFar({ top, height: 3000 }, 1000)).toBeCloseTo(far);
    }
  });

  it('is nothing of a read that is shorter than the screen until it is scrolled', () => {
    expect(readSoFar({ top: 100, height: 300 }, 1000)).toBe(0);
    expect(readSoFar({ top: -10, height: 300 }, 1000)).toBe(1);
  });
});

describe('a read keeps its place', () => {
  let top = 0;
  const body = () => {
    const el = document.createElement('div');
    el.getBoundingClientRect = () => ({ top, height: 3000 }) as DOMRect;
    return el;
  };
  const scroll = async (to: number) => {
    top = to;
    window.dispatchEvent(new Event('scroll'));
    await vi.advanceTimersByTimeAsync(20);
  };
  const places = () => updateLocalProgress.mock.calls.map((c) => c[1]);

  beforeEach(() => {
    vi.useFakeTimers({ now: 1_000_000 });
    vi.stubGlobal('innerHeight', 1000);
    top = 0;
    updateLocalProgress.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('from the start, and once a second at most as it is scrolled', async () => {
    const letGo = keepReadingPlace(body(), 'r', 600);
    expect(updateLocalProgress).toHaveBeenCalledWith('r', 0, 600);
    await scroll(-500);
    await scroll(-900);
    expect(places()).toEqual([0]);
    await vi.advanceTimersByTimeAsync(1000);
    await scroll(-1000);
    expect(places()).toEqual([0, 300]);
    letGo();
  });

  it('in a sheet that scrolls by itself, as a phone’s peek does', async () => {
    const sheet = document.body.appendChild(document.createElement('div'));
    const letGo = keepReadingPlace(body(), 'r', 600);
    await vi.advanceTimersByTimeAsync(1000);
    top = -1000;
    sheet.dispatchEvent(new Event('scroll'));
    await vi.advanceTimersByTimeAsync(20);
    expect(places()).toEqual([0, 300]);
    letGo();
    sheet.remove();
  });

  it('when the page is hidden, and as it goes, however lately it was kept', () => {
    const letGo = keepReadingPlace(body(), 'r', 600);
    top = -400;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(places()).toEqual([0]);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(places()).toEqual([0, 120]);
    top = -2000;
    letGo();
    expect(places()).toEqual([0, 120, 600]);
  });

  it('as it goes with its page, when its words are off it already', async () => {
    const el = body();
    const letGo = keepReadingPlace(el, 'r', 600);
    await scroll(-1000);
    expect(places()).toEqual([0]);
    // What Svelte does: the page is taken away, and then it is let go of.
    el.getBoundingClientRect = () => ({ top: 0, height: 0 }) as DOMRect;
    letGo();
    expect(places()).toEqual([0, 300]);
  });

  it('and nothing more once it has been let go of', async () => {
    keepReadingPlace(body(), 'r', 600)();
    updateLocalProgress.mockReset();
    await vi.advanceTimersByTimeAsync(2000);
    await scroll(-900);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(updateLocalProgress).not.toHaveBeenCalled();
  });
});

describe('its words, under the page’s one title', () => {
  it('leaves text that has no heading of the first level as it is', () => {
    const html = '<h2>One</h2><p>Lie down.</p><h3>Two</h3>';
    expect(underATitle(html)).toBe(html);
    // `<hr>` and `<header>` are no headings.
    expect(underATitle('<hr><h2>One</h2>')).toBe('<hr><h2>One</h2>');
  });

  it('puts every heading down a level when there is one, and nothing else', () => {
    expect(
      underATitle(
        '<h1 id="a">One</h1><hr><h2>Two</h2><p>An &lt;h1&gt; in words.</p><h6>Six</h6>'
      )
    ).toBe(
      '<h2 id="a">One</h2><hr><h3>Two</h3><p>An &lt;h1&gt; in words.</p><h6>Six</h6>'
    );
  });
});
