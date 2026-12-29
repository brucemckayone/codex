/**
 * Whether what was chosen comes into sight, and how: by where they come from,
 * how wide the window is, and what is over it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from '$tests/utils/component-test-utils.svelte';

type Told = {
  type: string;
  from: { url: URL; scroll: { x: number; y: number } } | null;
};
const kit = vi.hoisted(() => ({ tell: (_: unknown) => {} }));
vi.mock('$app/navigation', async () =>
  (await import('$tests/utils/kit')).navigation({
    afterNavigate: (told: (navigation: unknown) => void) => {
      kit.tell = told;
    },
  })
);
vi.mock('$app/state', () => ({
  page: { state: {} },
  navigating: { to: null },
}));
vi.mock('$lib/motion/view-transition', () => ({ reducedMotion: () => false }));

const { toTheList } = await import('./to-the-list.svelte');

/** The list begins this far down the page. */
const LIST = 900;
let wide = true;
let sheet = $state(false);
let stop = () => {};
const moved = vi.fn();

function open(of: Partial<Parameters<typeof toTheList>[0]> = {}) {
  const top = document.createElement('div');
  top.getBoundingClientRect = () => new DOMRect(0, 0, 100, LIST - scrollY);
  stop = $effect.root(() =>
    toTheList({
      top: () => top,
      chosen: () => true,
      far: () => false,
      sheet: () => sheet,
      ...of,
    })
  );
  flushSync();
}
/** They come from there, so far down, and Kit has scrolled. */
function come(path: string | null, type = 'link', y = 0) {
  kit.tell({
    type,
    from:
      path === null
        ? null
        : {
            url: new URL(`http://marrow.lvh.me:3000${path}`),
            scroll: { x: 0, y },
          },
  } satisfies Told);
}

beforeEach(() => {
  wide = true;
  sheet = false;
  moved.mockReset();
  vi.stubGlobal('scrollTo', moved);
  vi.stubGlobal('scrollY', 0);
  vi.stubGlobal('matchMedia', () => ({ matches: wide }));
});
afterEach(() => {
  stop();
  vi.unstubAllGlobals();
});

describe('on a wide window', () => {
  it('somebody who arrives with a choice made is at its list, at once', () => {
    open();
    come('/');
    expect(moved.mock.calls).toEqual([[{ top: LIST, behavior: 'instant' }]]);
  });

  it('in the turn they arrive in: nobody sees the top first', () => {
    const later = vi.fn();
    vi.stubGlobal('requestAnimationFrame', later);
    open();
    come('/');
    expect(moved).toHaveBeenCalledOnce();
    expect(later).not.toHaveBeenCalled();
  });

  it.each([
    '/explore',
    '/explore?who=open',
    '/watch',
    '/read?who=open',
  ])('the same choice made on the page, at %s, leaves it where it is', (path) => {
    open();
    come(path);
    expect(moved).not.toHaveBeenCalled();
  });

  it.each([
    ['Back or Forward', '/', 'popstate'],
    ['the page opened by its address', null, 'enter'],
  ])('%s moves nothing', (_, from, type) => {
    open();
    come(from, type);
    expect(moved).not.toHaveBeenCalled();
  });

  it('with nothing chosen it opens at its top', () => {
    open({ chosen: () => false });
    come('/');
    expect(moved).not.toHaveBeenCalled();
  });

  it('and with only what is a place of its own, such as a kind’s', () => {
    open({ came: () => false });
    come('/library');
    expect(moved).not.toHaveBeenCalled();
  });

  it('from far above its list a choice on the page goes there, to be followed', () => {
    open({ far: () => true });
    come('/explore');
    expect(moved.mock.calls).toEqual([[{ top: LIST, behavior: 'smooth' }]]);
  });

  it('who has lost their place to a link is at the list at once: a ride from the top follows nothing', () => {
    open({ far: () => true });
    come('/explore', 'link', 1603);
    expect(moved.mock.calls).toEqual([[{ top: LIST, behavior: 'instant' }]]);
  });

  it('under a sheet it waits, though they have only just arrived', () => {
    sheet = true;
    open();
    come('/');
    expect(moved).not.toHaveBeenCalled();
  });
});

describe('on a narrow one', () => {
  beforeEach(() => {
    wide = false;
  });

  it('a choice on the page is followed to its list, and who arrives is there', () => {
    open();
    come('/explore');
    come('/');
    expect(moved.mock.calls).toEqual([
      [{ top: LIST, behavior: 'smooth' }],
      [{ top: LIST, behavior: 'instant' }],
    ]);
  });
});
