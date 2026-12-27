/**
 * The frame round every step: what it says about saving and about the portal's
 * state, what it does when somebody else changed the portal, and which presses
 * it offers in each state.
 */
import { createRawSnippet } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import MakerFrame from './MakerFrame.svelte';

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

const deskOf = (over: Record<string, unknown> = {}) => ({
  saving: { status: 'idle', errorMessage: undefined, retry: vi.fn() },
  unsent: true,
  stale: null,
  leftBehind: null,
  canUndo: true,
  canRedo: false,
  undo: vi.fn(),
  redo: vi.fn(),
  keepMine: vi.fn(),
  letGo: vi.fn(),
  ...over,
});
const PORTAL = {
  id: 'p1',
  slug: 'quiet-water',
  state: 'draft',
  pageUp: false,
  onFront: false,
  inside: 0,
};
function show(
  over: Record<string, unknown> = {},
  portal: Partial<typeof PORTAL> = {},
  desk = deskOf()
) {
  const on = {
    ontheirs: vi.fn(),
    onaside: vi.fn(),
    oncopylink: vi.fn(),
    oncopy: vi.fn(),
    onsale: vi.fn(),
    onfront: vi.fn(),
    ondelete: vi.fn(),
  };
  component = mount(MakerFrame, {
    target: document.body,
    props: {
      desk,
      title: 'Quiet water',
      portal: { ...PORTAL, ...portal },
      step: 'path',
      changes: 0,
      wants: [],
      children: createRawSnippet(() => ({
        render: () => '<div><input id="box" /><p id="work">Work</p></div>',
      })),
      ...on,
      ...over,
    } as never,
  });
  flushSync();
  return { ...on, desk };
}
const text = (at: string) =>
  document.querySelector(at)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const press = (words: string) =>
  [...document.querySelectorAll<HTMLElement>('button, a')]
    .find((el) => el.textContent?.trim() === words)
    ?.click();
const steps = () =>
  [...document.querySelectorAll('.maker__steps a')].map((a) =>
    a.textContent?.trim()
  );

describe('its state', () => {
  it.each([
    [{ state: 'draft' }, 0, 'Draft. Only you can see it', 'Publish'],
    [{ state: 'live' }, 1, 'Live. 1 change not published', 'Publish 1 change'],
    [
      { state: 'live' },
      3,
      'Live. 3 changes not published',
      'Publish 3 changes',
    ],
    [{ state: 'live' }, 0, 'Live', ''],
    [{ state: 'off' }, 0, 'Off sale', 'Put it back on sale'],
  ])('%o with %i waiting: %s', (portal, changes, says, publish) => {
    show({ changes }, portal);
    expect(text('.maker__name .maker__wide')).toBe(says);
    expect(text('.maker__publish .maker__wide')).toBe(publish);
    expect(text('.maker__done')).toBe(publish ? '' : 'Published');
  });

  it.each([
    [{ state: 'draft' }, 0, 'Draft', 'Publish'],
    [{ state: 'live' }, 1, 'Live, 1 change', 'Publish'],
    [{ state: 'live' }, 3, 'Live, 3 changes', 'Publish'],
    [{ state: 'off' }, 0, 'Off sale', 'Put it back'],
  ])('%o with %i waiting is shorter on a phone: %s', (portal, changes, says, publish) => {
    show({ changes }, portal);
    expect(text('.maker__name .maker__short')).toBe(says);
    expect(text('.maker__publish .maker__short')).toBe(publish);
    // What is read out holds what is seen, for somebody who says it aloud.
    expect(
      document.querySelector('.maker__publish')?.getAttribute('aria-label')
    ).toContain(publish);
  });

  it('offers People only once it was on sale', () => {
    show();
    expect(steps()).not.toContain('People');
    unmount(component as never);
    component = null;
    show({}, { state: 'off' });
    expect(steps()).toContain('People');
  });

  it('marks the steps where something is missing, in words too', () => {
    show({ wants: ['price'], changes: 2 }, { state: 'live' });
    const marks = [...document.querySelectorAll('.maker__mark')].map((el) => [
      el.closest('a')?.getAttribute('href'),
      el.getAttribute('aria-label'),
    ]);
    expect(marks).toEqual([
      ['/studio/portals/p1/price', 'needs something'],
      ['/studio/portals/p1/publish', 'has changes'],
    ]);
  });

  it('brings the one that is open into view, along the bar only', () => {
    const at: Record<string, number> = { path: 90, people: 420 };
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: Element) {
        const step = this.getAttribute('href')?.split('/').at(-1) ?? '';
        return (
          step in at ? { left: at[step], width: 60 } : { left: 10, width: 370 }
        ) as DOMRect;
      }
    );
    const into = vi.fn();
    Element.prototype.scrollIntoView = into;
    const bar = () => document.querySelector('.maker__steps')?.scrollLeft;
    show({ step: 'people' }, { state: 'live' });
    // Its middle to the bar's middle: 450 to 195.
    expect(bar()).toBe(255);
    expect(into).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('has a name even without one', () => {
    show({ title: ' ' });
    expect(text('h1')).toBe('No name yet');
  });
});

describe('what it says about saving', () => {
  const saving = (status: string, errorMessage?: string) =>
    deskOf({ saving: { status, errorMessage, retry: vi.fn() } });

  it.each([
    ['idle', 'draft', 0, ''],
    ['pending', 'draft', 0, 'Saving'],
    ['saving', 'draft', 0, 'Saving'],
    ['saved', 'draft', 2, 'Saved'],
    ['saved', 'live', 2, 'Saved, not published'],
    ['saved', 'live', 0, 'Saved'],
    ['error', 'live', 2, ''],
  ])('%s, %s, %i waiting: "%s"', (status, state, changes, words) => {
    show({ changes }, { state }, saving(status));
    expect(text('.maker__saved')).toBe(words);
  });

  it('says where the words are when a save failed, why, and tries again', () => {
    const { desk } = show({}, {}, saving('error', 'No connection.'));
    expect(text('[role="alert"]')).toContain(
      'Not saved yet. Your words are kept on this device. No connection.'
    );
    press('Try again');
    expect(desk.saving.retry).toHaveBeenCalledOnce();
  });

  it('forgets a save that failed once nothing waits, for the other version was taken', () => {
    const failed = { status: 'error', errorMessage: 'x', retry: vi.fn() };
    const { onaside } = show(
      {},
      {},
      deskOf({ saving: failed, unsent: false, leftBehind: {} })
    );
    expect(document.querySelector('[role="alert"]')).toBeNull();
    press('Bring them back');
    expect(onaside).toHaveBeenCalledOnce();
  });
});

describe('changed somewhere else', () => {
  const stale = {
    rev: 7,
    did: 'saved' as const,
    by: 'Ana',
    at: '2026-12-26T12:00:00Z',
  };

  it('says by whom, never that it is saved, and gives both ways on', () => {
    const { desk, ontheirs } = show(
      {},
      {},
      deskOf({ stale, saving: { status: 'saved', retry: vi.fn() } })
    );
    expect(text('[role="alert"]')).toContain('Ana changed this portal');
    // In the bar that stays, for somebody far down a step.
    expect(document.querySelector('.maker__top [role="alert"]')).not.toBeNull();
    expect(text('.maker__saved')).toBe('');
    press('Show that version');
    expect(ontheirs).toHaveBeenCalledOnce();
    press('Keep mine');
    expect(desk.keepMine).toHaveBeenCalledOnce();
  });

  it.each([
    ['published', 'Ana published this portal somewhere else'],
    ['discarded', 'Ana threw the changes to this portal away somewhere else'],
  ])('says what they did: %s', (did, words) => {
    show({}, {}, deskOf({ stale: { ...stale, did } }));
    expect(text('[role="alert"]')).toContain(words);
  });

  it('has words for an account that is gone', () => {
    show({}, {}, deskOf({ stale: { ...stale, by: null } }));
    expect(text('[role="alert"]')).toContain(
      'This portal was changed somewhere else on 26 December at '
    );
  });

  it('shows what was put aside, and lets it go only when asked', () => {
    const { desk, onaside } = show({}, {}, deskOf({ leftBehind: {} }));
    press('Bring them back');
    expect(onaside).toHaveBeenCalledOnce();
    expect(desk.letGo).not.toHaveBeenCalled();
    press('Let them go');
    expect(desk.letGo).toHaveBeenCalledOnce();
  });
});

describe('undo and redo', () => {
  const key = (at: EventTarget, init: KeyboardEventInit) => {
    const event = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      metaKey: true,
      ...init,
    });
    at.dispatchEvent(event);
    return event;
  };

  it('work by key anywhere but in a box', () => {
    const { desk } = show();
    key(document.body, { key: 'z' });
    key(document.body, { key: 'Z', shiftKey: true });
    key(document.body, { key: 'y' });
    expect(desk.undo).toHaveBeenCalledTimes(1);
    expect(desk.redo).toHaveBeenCalledTimes(2);
    const box = document.querySelector('#box') as HTMLElement;
    expect(key(box, { key: 'z' }).defaultPrevented).toBe(false);
    expect(desk.undo).toHaveBeenCalledTimes(1);
  });

  it('can’t be pressed with nothing to take back', () => {
    show({}, {}, deskOf({ canUndo: false }));
    const button = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Undo"]'
    );
    expect(button?.disabled).toBe(true);
  });
});

describe('the menu', () => {
  async function words() {
    document.querySelector<HTMLElement>('.row-actions-trigger')?.click();
    await vi.waitFor(() =>
      expect(document.querySelector('.row-actions-menu')).not.toBeNull()
    );
    return [
      ...document.querySelectorAll('.row-actions-menu .dropdown-item'),
    ].map((item) => item.textContent?.trim());
  }

  it('of a draft', async () => {
    show();
    expect(await words()).toEqual([
      'Undo',
      'Redo',
      'Make a copy to work from',
      'Delete',
    ]);
  });

  it('of a live one with people inside: no Delete', async () => {
    show({}, { state: 'live', pageUp: true, inside: 3 });
    expect(await words()).toEqual([
      'Undo',
      'Redo',
      'Open its page',
      'Copy its link',
      'Show it on your landing page',
      'Make a copy to work from',
      'Take it off sale',
    ]);
  });

  it('of one off sale: its page only while it is up', async () => {
    const shut = [
      'Undo',
      'Redo',
      'Make a copy to work from',
      'Put it back on sale',
    ];
    show({}, { state: 'off', inside: 3 });
    expect(await words()).toEqual(shut);
    unmount(component as never);
    document.body.innerHTML = '';
    show({}, { state: 'off', pageUp: true, inside: 3 });
    expect(await words()).toEqual([
      ...shut.slice(0, 2),
      'Open its page',
      'Copy its link',
      ...shut.slice(2),
    ]);
  });
});
