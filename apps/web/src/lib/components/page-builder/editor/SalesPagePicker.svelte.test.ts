/** The picker of a portal's drawn sales page: what it offers, and what it says is in use. */
import { PORTAL_PAGE_IDS, type PortalPageId } from '@codex/validation/pure';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';
import SalesPagePicker from './SalesPagePicker.svelte';

let component: ReturnType<typeof mount> | null = null;
const onchoose = vi.fn();

function show(
  over: Partial<{
    value: PortalPageId | null;
    offered: readonly PortalPageId[];
    shown: PortalPageId;
    drawn: boolean;
  }> = {}
) {
  component = mount(SalesPagePicker, {
    target: document.body,
    props: {
      value: 'touch',
      offered: ['touch', 'gathering'],
      shown: 'touch',
      drawn: true,
      onchoose,
      ...over,
    },
  });
  flushSync();
}

const tiles = () => [
  ...document.querySelectorAll<HTMLButtonElement>('button[data-page]'),
];
const pressed = () =>
  tiles()
    .filter((t) => t.getAttribute('aria-pressed') === 'true')
    .map((t) => t.dataset.page);
const note = () => document.querySelector('[role="status"]')?.textContent;

afterEach(() => {
  if (component) unmount(component);
  component = null;
  onchoose.mockReset();
  document.body.innerHTML = '';
});

describe('SalesPagePicker', () => {
  test('offers only the pages the app can draw, in the order given', () => {
    show();
    expect(tiles().map((t) => t.dataset.page)).toEqual(['touch', 'gathering']);
    expect(pressed()).toEqual(['touch']);
    expect(note()).toBe('');
  });

  test('every page has a name, a line and its own picture', () => {
    show({ offered: PORTAL_PAGE_IDS });
    const seen = tiles().map((t) => ({
      name: t.querySelector('.spk__name')?.textContent?.trim(),
      line: t.querySelector('.spk__line')?.textContent?.trim(),
      picture: t.querySelector('img')?.getAttribute('src'),
    }));
    for (const key of ['name', 'line', 'picture'] as const) {
      expect(seen.every((s) => s[key])).toBe(true);
      expect(new Set(seen.map((s) => s[key])).size).toBe(8);
    }
  });

  test('a press chooses that page', () => {
    show();
    tiles()[1]?.click();
    expect(onchoose).toHaveBeenCalledWith('gathering');
  });

  test('nothing chosen: it says so, and marks the page a visitor gets', () => {
    show({ value: null });
    expect(pressed()).toEqual(['touch']);
    expect(note()).toBe(
      'You have not chosen one yet, so it is shown on Where you touch.'
    );
  });

  test('chosen before it is made: it names both, and marks only what is shown', () => {
    show({ value: 'through' });
    expect(pressed()).toEqual(['touch']);
    expect(note()).toBe(
      'You chose Through, which is still being made. Until it is ready, it is shown on Where you touch.'
    );
  });

  test.each([
    [true, 'A Drawn space does not use them.'],
    [false, 'They see this one once your space is Drawn.'],
  ])('drawn is %s: it says what visitors see now', (drawn, words) => {
    show({ drawn });
    expect(document.body.textContent).toContain(words);
  });
});
