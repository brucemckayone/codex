/**
 * @vitest-environment jsdom
 *
 * A phone's peek reads the piece's page only when a peek first opens
 * (Codex-4mxee.10.15): the frame never carries it, so every other place loads
 * lighter. The read begins as the finger lands, beside the page's data; the
 * card is held until BOTH are in, so the sheet never shows half a page; a page
 * that cannot be read sends the press to the whole page, as a failed data
 * read does.
 */
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const nav = vi.hoisted(() => ({
  preloadData: vi.fn(),
  pushState: vi.fn(),
  replaceState: vi.fn(),
  goto: vi.fn(),
}));
vi.mock('$app/navigation', () => nav);
vi.mock('$app/state', () => import('./__fixtures__/peek-page.mock.svelte'));

import DialogHarness from '$lib/components/ui/Dialog/DialogHarness.test.svelte';
import { peekState } from '$lib/piece/peek-state.svelte';
import { setPageState } from './__fixtures__/peek-page.mock.svelte';
import PiecePeekHost from './PiecePeekHost.svelte';

/** A promise the test settles by hand. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** The page "component": a name the snippet prints, so the test sees which one drew. */
type View = { name: string };
const piece = createRawSnippet((view: () => View, data: () => unknown) => ({
  render: () => `<p data-drawn>${view().name}: ${JSON.stringify(data())}</p>`,
}));

let component: ReturnType<typeof mount> | null = null;
let card: HTMLAnchorElement;

function render(loadPage: () => Promise<View>) {
  component = mount(PiecePeekHost, {
    target: document.body,
    props: { loadPage, piece },
  });
  card = document.createElement('a');
  card.className = 'sc__link';
  card.href = 'http://of-blood-and-bones.lvh.me/content/morning-somatic-flow';
  card.textContent = 'Morning Somatic Flow';
  document.body.appendChild(card);
  flushSync();
}

const settle = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
  flushSync();
};

beforeEach(() => {
  for (const fn of Object.values(nav)) fn.mockReset();
  // pushState / replaceState set the history entry's state, as Kit does.
  nav.pushState.mockImplementation(
    (_url: string, state: Record<string, unknown>) => setPageState(state)
  );
  nav.replaceState.mockImplementation(
    (_url: string, state: Record<string, unknown>) => setPageState(state)
  );
  setPageState({});
  peekState.open = null;
});

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  peekState.open = null;
});

describe('PiecePeekHost: the piece page is read when a peek first opens', () => {
  test('nothing reads the page until a card is touched; the touch reads it once, beside the data', () => {
    const loadPage = vi.fn(() => new Promise<View>(() => {}));
    nav.preloadData.mockReturnValue(new Promise(() => {}));
    render(loadPage);
    expect(loadPage).not.toHaveBeenCalled();

    card.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0 })
    );
    expect(nav.preloadData).toHaveBeenCalledWith(
      '/content/morning-somatic-flow'
    );
    expect(loadPage).toHaveBeenCalledTimes(1);

    // A second touch, and the press, ask nothing more of it: the read is kept.
    card.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0 })
    );
    card.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    );
    expect(loadPage).toHaveBeenCalledTimes(1);
  });

  test('the card is held until both the data and the page are in, then the page draws with both', async () => {
    const page = deferred<View>();
    const data = deferred<unknown>();
    nav.preloadData.mockReturnValue(data.promise);
    render(() => page.promise);

    card.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    );
    flushSync();
    expect(nav.pushState).toHaveBeenCalledWith(
      '/content/morning-somatic-flow',
      { frame: 'piece' }
    );
    expect(document.querySelector('.piece-peek-wait')).not.toBeNull();

    // The data first: still the held card, never half a page.
    data.resolve({
      type: 'loaded',
      status: 200,
      data: { title: 'Morning Somatic Flow' },
    });
    await settle();
    expect(document.querySelector('.piece-peek-wait')).not.toBeNull();
    expect(document.querySelector('[data-drawn]')).toBeNull();

    page.resolve({ name: 'the piece page' });
    await settle();
    expect(document.querySelector('.piece-peek-wait')).toBeNull();
    expect(document.querySelector('[data-drawn]')?.textContent).toBe(
      'the piece page: {"title":"Morning Somatic Flow"}'
    );
  });

  test('a page that cannot be read goes to the whole page, and the next press asks again', async () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    const loadPage = vi.fn(() => Promise.reject(new Error('chunk failed')));
    nav.preloadData.mockResolvedValue({
      type: 'loaded',
      status: 200,
      data: {},
    });
    render(loadPage);

    card.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    );
    await settle();
    expect(peekState.open).toBeNull();
    expect(back).toHaveBeenCalledTimes(1);
    expect(nav.goto).toHaveBeenCalledWith('/content/morning-somatic-flow');

    card.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    );
    await settle();
    expect(loadPage).toHaveBeenCalledTimes(2);
    back.mockRestore();
  });
});

describe('PiecePeekHost: an open peek is modal, as its aria-modal says', () => {
  const BEHIND = [
    'skip-link',
    'org-main',
    'org-footer',
    'action-bar',
    'dock',
    'frame-top',
  ];

  test('everything behind it is inert while it is open, and live again once it goes', async () => {
    nav.preloadData.mockReturnValue(new Promise(() => {}));
    render(() => new Promise<View>(() => {}));
    for (const name of BEHIND) {
      const el = document.createElement('div');
      el.className = name;
      document.body.appendChild(el);
    }
    const covered = () =>
      BEHIND.filter((name) =>
        document.querySelector(`.${name}`)?.hasAttribute('inert')
      );
    expect(covered()).toEqual([]);

    card.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    );
    await settle();
    expect(document.querySelector('.piece-peek[aria-modal="true"]')).not.toBe(
      null
    );
    expect(covered()).toEqual(BEHIND);

    if (component) await unmount(component);
    component = null;
    expect(covered()).toEqual([]);
  });
});

describe('PiecePeekHost: Escape puts away one thing', () => {
  /** Pressed where the focus is, as a key is. */
  const pressEscape = () => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      })
    );
    flushSync();
  };

  test('a dialog over the peek first, and the peek with the next one', async () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    nav.preloadData.mockResolvedValue({
      type: 'loaded',
      status: 200,
      data: {},
    });
    render(() => Promise.resolve({ name: 'the piece page' }));
    card.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    );
    await settle();
    expect(document.querySelector('[data-piece-peek]')).not.toBeNull();

    const onOpenChange = vi.fn();
    const dialog = mount(DialogHarness, {
      target: document.body,
      props: { open: true, onOpenChange },
    });
    await settle();
    pressEscape();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(back).not.toHaveBeenCalled();

    // The dialog is gone: now it is the peek's, which goes by a step Back.
    await unmount(dialog);
    pressEscape();
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });
});
