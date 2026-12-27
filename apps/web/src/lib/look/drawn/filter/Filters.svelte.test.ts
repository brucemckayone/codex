/**
 * The filter on a page: a column from 1024, a sheet below, each choice a link
 * that says what it would leave.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/navigation', async () =>
  (await import('$tests/utils/kit')).navigation()
);

import { player } from '$lib/components/player/global-player.svelte';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import FiltersHarness from './FiltersHarness.test.svelte';
import type { ChoiceGroup } from './filter.svelte';

let wide = true;
beforeEach(() => {
  wide = true;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width: 64rem') ? wide : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

let shown: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
  player.upNext = false;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const KIND: ChoiceGroup = {
  key: 'kind',
  title: 'What kind',
  choices: [
    {
      key: 'video',
      label: 'Films',
      href: '/library?kind=video',
      on: false,
      count: 5,
    },
    { key: 'audio', label: 'Recordings', href: '/library', on: true, count: 2 },
    {
      key: 'written',
      label: 'Reads',
      href: '/library?kind=written',
      on: false,
      count: 0,
    },
  ],
};

/** Each test's own name: a column left open is open again for the visit. */
let n = 0;
function draw(props: Record<string, unknown> = {}) {
  shown = mount(FiltersHarness, {
    target: document.body,
    props: { name: `page-${++n}`, groups: [KIND], ...props } as never,
  });
  flushSync();
}
const button = () =>
  document.querySelector<HTMLButtonElement>('[data-filters]');
const press = (el: Element | null | undefined) => {
  (el as HTMLElement).click();
  flushSync();
};
const column = () => document.querySelector<HTMLElement>('aside.fl');
const choices = (root: Element = document.body) => [
  ...root.querySelectorAll<HTMLElement>('.fl__c'),
];

describe('on a computer', () => {
  it('opens a column beside the list, and puts it away', () => {
    draw();
    expect(column()).toBeNull();
    expect(button()?.getAttribute('aria-expanded')).toBe('false');
    expect(button()?.hasAttribute('aria-haspopup')).toBe(false);
    press(button());
    expect(column()?.id).toBe(button()?.getAttribute('aria-controls'));
    expect(button()?.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    press(button());
    expect(column()).toBeNull();
  });

  it('says what each choice would leave, and one that leaves nothing is no way anywhere', () => {
    draw();
    press(button());
    const [films, recordings, reads] = choices();
    expect(films?.textContent).toBe('Films 5');
    expect(films?.getAttribute('href')).toBe('/library?kind=video');
    expect(films?.hasAttribute('data-sveltekit-replacestate')).toBe(false);
    expect(recordings?.getAttribute('aria-current')).toBe('true');
    expect(reads?.tagName).toBe('SPAN');
    expect(reads?.textContent).toBe('Reads 0');
  });

  it('opened by a key, the focus is on the first choice, and Escape gives it back', () => {
    draw();
    button()?.focus();
    // A key's click is one of no clicks.
    press(button());
    expect(document.activeElement).toBe(choices()[0]);
    choices()[0]?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    flushSync();
    expect(document.activeElement).toBe(button());
  });

  it('opened by a hand, the focus stays where it was, and there is no ring', () => {
    draw();
    button()?.focus();
    button()?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, detail: 1 })
    );
    flushSync();
    expect(column()).not.toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it('left open from before, it does not take the focus', () => {
    draw();
    press(button());
    if (shown) unmount(shown);
    n--;
    draw();
    expect(column()).not.toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('Escape puts it away, and the focus is on its button', () => {
    draw();
    press(button());
    choices()[0]?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    flushSync();
    expect(column()).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it('is never beside Up next: each puts the other away', () => {
    draw();
    player.upNext = true;
    flushSync();
    press(button());
    expect(player.upNext).toBe(false);
    expect(column()).not.toBeNull();
    player.upNext = true;
    flushSync();
    expect(column()).toBeNull();
  });

  it('is still open on the page come back to', () => {
    draw({ name: 'kept' });
    press(button());
    if (shown) unmount(shown);
    draw({ name: 'kept' });
    expect(column()).not.toBeNull();
  });

  it('shows the fullest topics first, and all of them at a press', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      key: `t${i}`,
      label: `Topic ${i}`,
      href: `?topic=t${i}`,
      on: false,
      count: i + 1,
    }));
    draw({
      groups: [
        { key: 'topic', title: 'Topic', choices: many, most: 8, stacked: true },
      ],
    });
    press(button());
    expect(choices()).toHaveLength(8);
    press(document.querySelector('.fl__e'));
    expect(choices()).toHaveLength(12);
  });
});

describe('on a phone', () => {
  beforeEach(() => {
    wide = false;
  });

  it('comes up as a sheet, whose button says what it will show and closes it', async () => {
    draw();
    expect(button()?.getAttribute('aria-haspopup')).toBe('dialog');
    press(button());
    const sheet = await vi.waitFor(() => {
      const el = document.querySelector<HTMLElement>('[role="dialog"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(column()).toBeNull();
    expect(choices(sheet)).toHaveLength(3);
    const show = sheet.querySelector<HTMLButtonElement>('.dr-btn');
    expect(show?.textContent).toBe('Show 5 films');
    press(show);
    expect(button()?.getAttribute('aria-expanded')).toBe('false');
  });

  it('is one step back, however much is chosen in it', async () => {
    draw();
    press(button());
    await vi.waitFor(() =>
      expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    );
    const first = choices()[0];
    expect(first?.hasAttribute('data-sveltekit-replacestate')).toBe(false);
    first?.addEventListener('click', (event) => event.preventDefault());
    press(first);
    expect(choices()[0]?.hasAttribute('data-sveltekit-replacestate')).toBe(
      true
    );
  });

  it('has nothing to show, and says so', async () => {
    draw({ some: false });
    press(button());
    await vi.waitFor(() =>
      expect(
        document.querySelector<HTMLButtonElement>('[role="dialog"] .dr-btn')
          ?.disabled
      ).toBe(true)
    );
  });
});

describe('what is on', () => {
  const taken = [
    { key: 'kind', label: 'Films', href: '/library?topic=ritual' },
    { key: 'topic', label: 'Ritual', href: '/library?kind=video' },
  ];
  it('is words to press, one by one or all at once', () => {
    draw({ taken });
    const links = [...document.querySelectorAll<HTMLAnchorElement>('.fl-w a')];
    expect(links.map((a) => a.textContent?.trim())).toEqual([
      `${m.drawn_filter_off()} Films`,
      `${m.drawn_filter_off()} Ritual`,
      m.yl_clear(),
    ]);
    expect(links[0]?.getAttribute('href')).toBe('/library?topic=ritual');
    expect(button()?.getAttribute('aria-label')).toBe(
      m.yl_filters_on({ count: '2' })
    );
  });
  it('is nothing at all with nothing on, and one alone needs no Clear', () => {
    draw();
    expect(document.querySelector('.fl-w')).toBeNull();
    if (shown) unmount(shown);
    draw({ taken: taken.slice(0, 1) });
    expect(document.querySelectorAll('.fl-w a')).toHaveLength(1);
  });
});

describe('for a page that goes there itself', () => {
  const taken = [
    { key: 'kind', label: 'Films', href: '/library?topic=ritual' },
    { key: 'topic', label: 'Ritual', href: '/library?kind=video' },
  ];
  /** A press as the browser makes it; answers whether the browser still follows the link. */
  function follows(el: Element | null | undefined, how: MouseEventInit = {}) {
    const event = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      ...how,
    });
    // jsdom follows nothing: what it was told is what is read.
    let left = true;
    const last = (e: Event) => {
      left = !e.defaultPrevented;
      e.preventDefault();
    };
    window.addEventListener('click', last, { once: true });
    el?.dispatchEvent(event);
    flushSync();
    return left;
  }
  const links = () => [
    choices()[0],
    document.querySelector('.fl__t a'),
    ...document.querySelectorAll('.fl-w a'),
  ];

  it('each press hands it the address, and the browser stays where it is', () => {
    const go = vi.fn();
    draw({ taken, go });
    press(button());
    expect(links().map((link) => follows(link))).toEqual(
      links().map(() => false)
    );
    expect(go.mock.calls.flat()).toEqual([
      '/library?kind=video',
      '/library',
      '/library?topic=ritual',
      '/library?kind=video',
      '/library',
    ]);
  });

  it('in the sheet too, which still counts it as one step', async () => {
    wide = false;
    const go = vi.fn();
    draw({ go });
    press(button());
    await vi.waitFor(() =>
      expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    );
    expect(follows(choices()[0])).toBe(false);
    expect(go).toHaveBeenCalledExactlyOnceWith('/library?kind=video');
    expect(choices()[0]?.hasAttribute('data-sveltekit-replacestate')).toBe(
      true
    );
  });

  it.each([
    ['Command', { metaKey: true }],
    ['Ctrl', { ctrlKey: true }],
    ['Shift', { shiftKey: true }],
    ['the middle button', { button: 1 }],
  ])('with %s it is an ordinary link', (_, how) => {
    const go = vi.fn();
    draw({ taken, go });
    press(button());
    for (const link of links()) expect(follows(link, how)).toBe(true);
    expect(go).not.toHaveBeenCalled();
  });

  it('not given, every one of them is an ordinary link', () => {
    draw({ taken });
    press(button());
    for (const link of links()) expect(follows(link)).toBe(true);
  });

  it('put away, the focus goes to its own button, not to another filter’s on the page', () => {
    const beneath = document.body.appendChild(document.createElement('button'));
    beneath.dataset.filters = '';
    draw({ go: vi.fn() });
    const own = [
      ...document.querySelectorAll<HTMLElement>('[data-filters]'),
    ][1];
    press(own);
    column()?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    flushSync();
    expect(column()).toBeNull();
    expect(document.activeElement).toBe(own);
  });
});
