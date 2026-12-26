/**
 * Whether what was chosen comes into sight, and how: by where they come from,
 * how wide the window is, and what is over it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from '$tests/utils/component-test-utils.svelte';

type Told = {
  type: string;
  from: { url: URL } | null;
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
const frames: (() => void)[] = [];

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
/** They come from there, and the browser draws its next frame. */
function come(path: string | null, type = 'link') {
  kit.tell({
    type,
    from:
      path === null
        ? null
        : { url: new URL(`http://marrow.lvh.me:3000${path}`) },
  } satisfies Told);
  for (const frame of frames.splice(0)) frame();
}

beforeEach(() => {
  wide = true;
  sheet = false;
  moved.mockReset();
  vi.stubGlobal('scrollTo', moved);
  vi.stubGlobal('scrollY', 0);
  frames.length = 0;
  vi.stubGlobal('requestAnimationFrame', (frame: () => void) =>
    frames.push(frame)
  );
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

  it('and stays there: the root layout puts a new page to its top first', () => {
    open();
    frames.push(() => moved(0, 0));
    come('/');
    expect(moved.mock.calls).toEqual([
      [0, 0],
      [{ top: LIST, behavior: 'instant' }],
    ]);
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
