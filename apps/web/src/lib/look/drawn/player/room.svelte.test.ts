/**
 * Cinema and the whole screen: what they do to the page round the film, and
 * that all of it is put back, however they end.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { room } from './room.svelte';

const html = document.documentElement;
const film = () => document.querySelector('.film') as HTMLElement;
const inert = () =>
  [...document.querySelectorAll<HTMLElement>('body *')]
    .filter((el) => el.inert)
    .map((el) => el.id);
let leave: () => void;

function page() {
  document.body.innerHTML = `
    <div id="app"><div class="org-layout">
      <nav id="panel"></nav>
      <main id="main"><article id="piece"><div id="stage"><div class="film"><video></video></div></div><header id="words"></header></article></main>
      <footer id="foot"></footer>
    </div></div><div id="toasts"></div>`;
  leave = room.stand(film(), true);
}

let full: Element | null = null;
beforeEach(() => {
  full = null;
  vi.useFakeTimers();
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    get: () => full,
  });
  html.requestFullscreen = vi.fn(async () => {
    full = html;
  });
  document.exitFullscreen = vi.fn(async () => {
    full = null;
  });
});
afterEach(() => {
  room.set(null);
  leave();
  document.body.innerHTML = '';
  Reflect.deleteProperty(document, 'fullscreenElement');
  Reflect.deleteProperty(html, 'requestFullscreen');
  Reflect.deleteProperty(document, 'exitFullscreen');
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('cinema', () => {
  // The ground it goes dark on is the page's: `../lands.test.ts`.
  it('is still the page, and nothing on it is taken away', () => {
    page();
    room.toggle('cinema');
    expect(html.dataset.room).toBe('cinema');
    expect(inert()).toEqual([]);
    expect(html.requestFullscreen).not.toHaveBeenCalled();
    room.toggle('cinema');
    expect(html.dataset.room).toBeUndefined();
  });

  it('leaves the page’s ground alone: a recording that comes after it stands on the dark', () => {
    page();
    const layout = document.querySelector<HTMLElement>('.org-layout');
    room.set('cinema');
    dispatchEvent(new CustomEvent('player:follow', { detail: '/content/b' }));
    leave();
    // The next page is a recording's, and the layout says what that stands on.
    layout?.setAttribute('data-ground', 'dark');
    leave = room.stand(film(), false);
    expect(room.is).toBeNull();
    expect(layout?.dataset.ground).toBe('dark');
  });

  it('is not a recording’s', () => {
    page();
    room.set('cinema');
    leave();
    room.set(null);
    page();
    room.set('cinema');
    leave = room.stand(film(), false);
    expect(room.is).toBeNull();
  });
});

describe('the whole screen', () => {
  it('leaves the film alone in reach, and asks the browser for all of it', async () => {
    page();
    room.set('full');
    expect(inert()).toEqual(['panel', 'words', 'foot']);
    await vi.advanceTimersByTimeAsync(0);
    expect(html.requestFullscreen).toHaveBeenCalledTimes(1);
    room.set(null);
    await vi.advanceTimersByTimeAsync(0);
    expect(inert()).toEqual([]);
    expect(document.exitFullscreen).toHaveBeenCalledTimes(1);
  });

  it('goes from cinema to it and back, and leaves nothing of it', () => {
    page();
    room.set('cinema');
    room.set('full');
    expect(inert()).not.toEqual([]);
    room.set('cinema');
    expect(inert()).toEqual([]);
  });

  it('ends when the browser’s own does, and at Escape, but a panel closes first', () => {
    page();
    room.set('full');
    full = null;
    document.dispatchEvent(new Event('fullscreenchange'));
    expect(room.is).toBeNull();
    room.set('full');
    const panel = document.body.appendChild(document.createElement('div'));
    panel.setAttribute('role', 'dialog');
    const pressEscape = () =>
      dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    pressEscape();
    expect(room.is).toBe('full');
    // One that is kept there unseen is not in the way: Search's screen is.
    panel.hidden = true;
    pressEscape();
    expect(room.is).toBeNull();
  });

  it('of a film on an iPhone is the phone’s own', () => {
    page();
    Reflect.deleteProperty(html, 'requestFullscreen');
    const enter = vi.fn();
    Object.assign(document.querySelector('video') as object, {
      webkitEnterFullscreen: enter,
    });
    room.set('full');
    expect(enter).toHaveBeenCalledTimes(1);
    expect(room.is).toBeNull();
  });
});

describe('the page goes', () => {
  it('and the room with it', () => {
    page();
    room.set('full');
    leave();
    expect(room.is).toBeNull();
    expect(inert()).toEqual([]);
  });

  /** Up next takes the page along, and the next one's is still to come. */
  const follows = () => {
    dispatchEvent(new CustomEvent('player:follow', { detail: '/content/b' }));
    // The address is the next page's before this one's stage goes.
    history.replaceState({}, '', '/content/b');
    leave();
  };
  const comes = (path: string) => {
    history.replaceState({}, '', path);
    page();
  };
  afterEach(() => history.replaceState({}, '', '/'));

  it('but Up next keeps it for its own page, however slow that is', () => {
    page();
    room.set('cinema');
    follows();
    vi.advanceTimersByTime(8000);
    expect(room.is).toBe('cinema');
    comes('/content/b');
    vi.advanceTimersByTime(20_000);
    expect(room.is).toBe('cinema');
  });

  it('and for no other: they have gone somewhere themselves', () => {
    page();
    room.set('cinema');
    follows();
    comes('/content/c');
    expect(room.is).toBeNull();
  });

  it('and Escape ends the waiting', () => {
    page();
    room.set('full');
    follows();
    dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(room.is).toBeNull();
    comes('/content/b');
    expect(room.is).toBeNull();
  });

  it('and once that has it, the room goes with it as with any other', () => {
    page();
    room.set('cinema');
    follows();
    comes('/content/b');
    leave();
    expect(room.is).toBeNull();
  });

  it('Back while it is still loading, to a page with nothing that plays', () => {
    page();
    room.set('cinema');
    dispatchEvent(new CustomEvent('player:follow', { detail: '/content/b' }));
    history.replaceState({}, '', '/explore');
    leave();
    expect(room.is).toBeNull();
    expect(html.dataset.room).toBeUndefined();
  });

  it('Back while the room is empty and waits', () => {
    page();
    room.set('full');
    dispatchEvent(new CustomEvent('player:follow', { detail: '/content/b' }));
    history.replaceState({}, '', '/content/b');
    leave();
    history.replaceState({}, '', '/explore');
    dispatchEvent(new PopStateEvent('popstate'));
    expect(room.is).toBeNull();
  });

  it('and does not keep it for ever', () => {
    page();
    room.set('cinema');
    follows();
    vi.advanceTimersByTime(10_000);
    expect(room.is).toBeNull();
    expect(html.dataset.room).toBeUndefined();
  });
});

describe('the film on its way', () => {
  /** A phone: the film lies on the page, and the screen stands upright. */
  function phone() {
    page();
    const animate = vi.fn();
    film().animate = animate;
    film().getBoundingClientRect = () =>
      html.dataset.room === 'full'
        ? new DOMRect(0, 0, 390, 844)
        : new DOMRect(0, 79, 390, 219.375);
    return () => animate.mock.lastCall?.[0] as Keyframe[];
  }

  it('keeps its shape, to the whole screen and back', () => {
    const frames = phone();
    room.set('full');
    // The picture is as wide on both, so it only comes down to the middle.
    expect(frames()[0]?.transform).toBe('translate(0px, -233.3125px) scale(1)');
    expect(frames()[0]?.zIndex).toBeUndefined();
    room.set(null);
    expect(frames()[0]?.transform).toBe('translate(0px, 233.3125px) scale(1)');
    // Over the words it flies across.
    expect(frames().map(({ zIndex }) => zIndex)).toEqual([2, 2]);
  });

  it('comes from where a finger let it go', () => {
    const frames = phone();
    room.set('full');
    room.set(null, new DOMRect(19.5, 290, 351, 760));
    expect(frames()[0]?.transform).toBe(
      'translate(0px, 481.3125px) scale(0.9)'
    );
  });
});
