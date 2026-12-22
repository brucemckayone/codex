/**
 * For you's Continue (Codex-4mxee.5.2): one slider with its count, each card
 * its own menu, the menu's actions reaching the browser's stores (which roll
 * back on a refusal: progress.test.ts, library.test.ts), a toast when they do,
 * and Start here only when nothing is started.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { ForYouPiece } from '$lib/for-you/types';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return new URL('http://studio-alpha.lvh.me:3000/');
    },
    state: {},
  },
}));
// Each action answers its undo once the server holds it, null on a refusal.
const { removeFromContinue, markFinished, undo } = vi.hoisted(() => {
  const undo = vi.fn(async () => true);
  return {
    undo,
    removeFromContinue: vi.fn(
      async (_id: string): Promise<(() => Promise<boolean>) | null> => undo
    ),
    markFinished: vi.fn(
      async (
        _id: string,
        _length: number,
        _was: unknown
      ): Promise<(() => Promise<boolean>) | null> => undo
    ),
  };
});
vi.mock('$lib/collections', () => ({ removeFromContinue, markFinished }));
type Added = {
  title: string;
  variant: string;
  action?: { label: string; onPress: () => void };
};
const { toastError, toastAdd, toastDismiss } = vi.hoisted(() => {
  let next = 0;
  return {
    toastError: vi.fn(),
    toastAdd: vi.fn((_data: Added) => ({ id: `t${++next}` })),
    toastDismiss: vi.fn(),
  };
});
vi.mock('$lib/components/ui/Toast', () => ({
  toast: {
    error: toastError,
    success: vi.fn(),
    add: toastAdd,
    dismiss: toastDismiss,
  },
}));

import ForYouContinue from './ForYouContinue.svelte';

const PLAYED = '2026-12-10T09:00:00.000Z';

function item(id: string): ContinueWatchingItem {
  return {
    id,
    title: `Piece ${id}`,
    slug: id,
    organizationSlug: 'studio-alpha',
    thumbnail: null,
    contentType: 'video',
    duration: 600,
    progress: {
      positionSeconds: 120,
      durationSeconds: 600,
      completed: false,
      percentComplete: 20,
      updatedAt: PLAYED,
      practiceCompletedAt: null,
      dismissedAt: null,
    },
    accessType: 'purchased',
    purchaseDisputedAt: null,
  } as ContinueWatchingItem;
}

const PICK = {
  id: 'pick',
  title: 'A first film',
  slug: 'a-first-film',
  contentType: 'video',
  description: null,
  organization: { slug: 'studio-alpha' },
  mediaItem: { durationSeconds: 600 },
} as unknown as ForYouPiece;

let component: ReturnType<typeof mount> | null = null;

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

function draw(props: Partial<Parameters<typeof mount>[1]['props']> = {}) {
  component = mount(ForYouContinue, {
    target: document.body,
    props: {
      read: { ok: true, value: { items: [item('a'), item('b')], total: 2 } },
      portals: { ok: true, value: [] },
      startPick: PICK,
      localProgress: [],
      orgSlug: 'studio-alpha',
      ...props,
    } as never,
  });
  flushSync();
}

const heading = () => document.querySelector('h2');
const dotsFor = (title: string) =>
  document.querySelector<HTMLButtonElement>(
    `button[aria-label="${m.for_you_card_more({ title })}"]`
  );
/** An action in the menu that is open. */
const button = (name: string) =>
  [
    ...document.querySelectorAll<HTMLButtonElement>('.fy-cm[data-open] button'),
  ].find((b) => b.textContent?.trim() === name);

// happy-dom has no scrollIntoView; the slider calls it as focus moves in.
Element.prototype.scrollIntoView ??= () => {};

describe('Continue', () => {
  test('one slider, the count read with its heading', () => {
    draw();
    expect(heading()?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      `${m.for_you_continue_title()} ${m.for_you_continue_count({ count: '2' })}`
    );
    expect(document.body.textContent).toContain('Piece a');
    expect(document.body.textContent).toContain('Piece b');
  });

  test('a card this device removed after its last play is gone, and the count follows', () => {
    draw({
      localProgress: [
        { contentId: 'a', dismissedAt: '2026-12-10T10:00:00.000Z' },
      ],
    });
    expect(document.body.textContent).not.toContain('Piece a');
    expect(heading()?.textContent).toContain(
      m.for_you_continue_count({ count: '1' })
    );
  });

  test('the dots turn the card into its menu, its first action focused', async () => {
    draw();
    const dots = dotsFor('Piece a');
    expect(dots?.getAttribute('aria-expanded')).toBe('false');
    dots?.click();
    flushSync();
    expect(dots?.getAttribute('aria-expanded')).toBe('true');
    await vi.waitFor(() =>
      expect(document.activeElement?.textContent?.trim()).toBe(
        m.for_you_card_details()
      )
    );
  });

  test('Remove from Continue reaches the store; a refusal takes the toast away and says so', async () => {
    removeFromContinue.mockResolvedValueOnce(null);
    draw();
    dotsFor('Piece a')?.click();
    flushSync();
    button(m.for_you_card_remove())?.click();
    await vi.waitFor(() => expect(toastError).toHaveBeenCalled());

    expect(removeFromContinue).toHaveBeenCalledWith('a');
    expect(toastDismiss).toHaveBeenCalledWith(
      toastAdd.mock.results[0]?.value.id
    );
    expect(toastError).toHaveBeenCalledWith(m.for_you_remove_failed());
  });

  test('Mark as finished reaches the store with its length and the card as served; a refusal says so', async () => {
    markFinished.mockResolvedValueOnce(null);
    draw();
    dotsFor('Piece b')?.click();
    flushSync();
    button(m.for_you_card_finished())?.click();
    await vi.waitFor(() => expect(toastError).toHaveBeenCalled());

    expect(markFinished).toHaveBeenCalledWith('b', 600, {
      positionSeconds: 120,
      durationSeconds: 600,
      updatedAt: PLAYED,
    });
    expect(toastError).toHaveBeenCalledWith(m.for_you_finish_failed());
  });

  // Codex-4mxee.10.6: H's toast and its Undo (kit/app.js `data-ct-do`).
  test('Remove says so in H’s words, with Undo; Undo puts it back', async () => {
    draw();
    dotsFor('Piece a')?.click();
    flushSync();
    button(m.for_you_card_remove())?.click();

    expect(toastAdd).toHaveBeenCalledTimes(1);
    const shown = toastAdd.mock.calls[0]?.[0];
    expect(shown?.title).toBe(
      'Removed Piece a from Continue. It is still in Your library.'
    );
    expect(shown?.action?.label).toBe('Undo');

    shown?.action?.onPress();
    await vi.waitFor(() => expect(undo).toHaveBeenCalledTimes(1));
    expect(toastError).not.toHaveBeenCalled();
  });

  test('Mark as finished says so, with Undo; a failed Undo says so', async () => {
    undo.mockResolvedValueOnce(false);
    draw();
    dotsFor('Piece b')?.click();
    flushSync();
    button(m.for_you_card_finished())?.click();

    const shown = toastAdd.mock.calls[0]?.[0];
    expect(shown?.title).toBe('Marked Piece b as finished.');
    shown?.action?.onPress();
    await vi.waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        m.for_you_undo_finish_failed({ title: 'Piece b' })
      )
    );
  });

  test('a newer Undo takes the last one’s place, as H has one toast', async () => {
    draw();
    dotsFor('Piece a')?.click();
    flushSync();
    button(m.for_you_card_remove())?.click();
    await vi.waitFor(() => expect(removeFromContinue).toHaveBeenCalled());
    dotsFor('Piece b')?.click();
    flushSync();
    button(m.for_you_card_finished())?.click();

    expect(toastAdd).toHaveBeenCalledTimes(2);
    expect(toastDismiss).toHaveBeenCalledWith(
      toastAdd.mock.results[0]?.value.id
    );
  });
});

describe('Start here', () => {
  test('shows only when nothing is started', () => {
    draw({ read: { ok: true, value: { items: [], total: 0 } } });
    expect(heading()?.textContent?.trim()).toBe(m.for_you_start_title());
    expect(document.body.textContent).toContain('A first film');
  });

  test('not while something is in progress', () => {
    draw();
    expect(document.body.textContent).not.toContain(m.for_you_start_title());
  });

  test('not when a portal is your way in', () => {
    draw({
      read: { ok: true, value: { items: [], total: 0 } },
      portals: { ok: true, value: [{ pageId: 'p1' }] },
    });
    expect(document.body.textContent?.trim()).toBe('');
  });

  test('a failed read keeps its box and says so: never Start here, never empty', () => {
    draw({ read: { ok: false } });
    expect(document.body.textContent).toContain(m.for_you_continue_failed());
    expect(document.body.textContent).not.toContain(m.for_you_start_title());
  });
});
