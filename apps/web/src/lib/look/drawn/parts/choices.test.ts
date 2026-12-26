/**
 * What a piece's little menu holds, in whatever list it is: one rule for all
 * of them. And what an Undo from it puts back.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaybackProgress } from '$lib/collections';
import * as m from '$paraglide/messages';

const kept = vi.hoisted(() => ({
  own: new Map<string, unknown>(),
  library: new Map<string, unknown>(),
  underWay: undefined as unknown,
}));
const sent = vi.hoisted(() => ({
  markFinished: vi.fn(async () => async () => true),
  removeFromContinue: vi.fn(async () => async () => true),
}));
vi.mock('$lib/collections', () => ({
  progressCollection: { state: kept.own },
  libraryCollection: { state: kept.library },
  ...sent,
}));
vi.mock('$lib/collections/saved', () => ({
  savedCollection: { state: new Map() },
  savePiece: vi.fn(),
  unsavePiece: vi.fn(),
  loadSavedFromServer: vi.fn(),
}));
vi.mock('$lib/org-copy/org-copy.svelte', () => ({
  orgCopy: { sets: () => ({ activity: { underWay: kept.underWay } }) },
}));
const toast = vi.hoisted(() => ({
  add: vi.fn((_: unknown) => ({ id: 'said' })),
  success: vi.fn(),
  error: vi.fn(),
  dismiss: vi.fn(),
}));
vi.mock('$lib/components/ui/Toast', () => ({ toast }));

const { player } = await import('$lib/components/player/global-player.svelte');
const { choicesOf, playNext } = await import('./choices');
const { takeReadOn } = await import('../piece/read-on');

type Of = Parameters<typeof choicesOf>[0];
const AT = '2026-12-25T08:00:00.000Z';
const LATER = '2026-12-25T10:00:00.000Z';
const piece = (id: string) => ({
  id,
  kind: 'audio' as const,
  title: id,
  href: `/content/${id}`,
  poster: null,
  durationSeconds: 600,
  line: 'Recording, 10 min',
});
const of = (over: Partial<Of> = {}): Of => ({
  kind: 'audio',
  href: '/content/a',
  save: { id: 'a', title: 'A', organizationId: 'org' } as Of['save'],
  plays: piece('a'),
  opens: true,
  length: 600,
  ...over,
});
const READ = { kind: 'written', plays: null } as const;
const own = (over: Partial<PlaybackProgress> = {}) =>
  kept.own.set('a', {
    contentId: 'a',
    positionSeconds: 300,
    durationSeconds: 600,
    completed: false,
    percentComplete: 50,
    updatedAt: AT,
    syncedAt: AT,
    ...over,
  });
const served = (positionSeconds: number, updatedAt: string) => ({
  id: 'a',
  duration: 600,
  progress: {
    positionSeconds,
    durationSeconds: 600,
    completed: false,
    updatedAt,
  },
});
const words = (over?: Partial<Of>) =>
  choicesOf(of(over)).map((choice) => choice.words);
const press = (word: string, over?: Partial<Of>) =>
  choicesOf(of(over))
    .find((choice) => choice.words === word)
    ?.act?.();
/** The Undo of what was said last. */
const undo = () =>
  (
    toast.add.mock.lastCall?.[0] as { action: { onPress: () => void } }
  ).action.onPress();

beforeEach(() => {
  kept.own.clear();
  kept.library.clear();
  kept.underWay = { ok: true, value: { items: [], total: 0 } };
  player.queue = [];
  player.piece = null;
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('what a menu holds', () => {
  it('for one that is open: that they have finished it, and nothing of Carry on', () => {
    expect(words()).toContain(m.drawn_choice_finish());
    expect(words()).not.toContain(m.drawn_carry_on());
    expect(words()).not.toContain(m.drawn_choice_takeout());
  });

  it('for one they have begun: to carry on, and to take it out', () => {
    own();
    for (const over of [{}, READ]) {
      expect(words(over)).toEqual(
        expect.arrayContaining([
          m.drawn_carry_on(),
          m.drawn_choice_finish(),
          m.drawn_choice_takeout(),
        ])
      );
    }
  });

  it('knows one begun on another device', () => {
    kept.underWay = { ok: true, value: { items: [served(60, AT)], total: 1 } };
    expect(words()).toContain(m.drawn_carry_on());
  });

  it('on Carry on keeps that list its own words, and its card does the rest', () => {
    own();
    const all = words({ onfinish: vi.fn(), onremove: vi.fn() });
    expect(all).toContain(m.drawn_choice_remove());
    expect(all).not.toContain(m.drawn_choice_takeout());
    expect(all).not.toContain(m.drawn_carry_on());
  });

  it('for one that is not open: neither, begun or not', () => {
    own();
    const all = words({ opens: false, plays: null });
    expect(all).not.toContain(m.drawn_carry_on());
    expect(all).not.toContain(m.drawn_choice_finish());
  });

  it('for a finished one, here or in their library: not once more', () => {
    own({ completed: true });
    expect(words()).not.toContain(m.drawn_choice_finish());
    kept.own.clear();
    kept.library.set('a', {
      content: { id: 'a' },
      progress: { positionSeconds: 600, completed: true, updatedAt: AT },
    });
    expect(words()).not.toContain(m.drawn_choice_finish());
  });

  it('never offers to finish what has nothing in it, or what may be begun elsewhere', () => {
    expect(words({ length: null })).not.toContain(m.drawn_choice_finish());
    for (const unread of [undefined, { ok: false }]) {
      kept.underWay = unread;
      expect(words()).not.toContain(m.drawn_choice_finish());
    }
  });

  it('no two choices share a sign, which is what the menu tells them apart by', () => {
    own();
    for (const over of [{}, READ, { onremove: vi.fn() }]) {
      const signs = choicesOf(of(over)).map((choice) => choice.icon);
      expect(new Set(signs).size).toBe(signs.length);
    }
  });
});

describe('what its choices do', () => {
  it('finish: sent with the later place, so an Undo gives back that one', () => {
    own({ positionSeconds: 300, updatedAt: AT });
    kept.underWay = {
      ok: true,
      value: { items: [served(420, LATER)], total: 1 },
    };
    press(m.drawn_choice_finish());
    expect(sent.markFinished).toHaveBeenCalledWith('a', 600, {
      positionSeconds: 420,
      durationSeconds: 600,
      updatedAt: LATER,
    });
  });

  it('finish: one they took off Carry on has a place too', () => {
    own({ dismissedAt: LATER });
    expect(words()).not.toContain(m.drawn_choice_takeout());
    press(m.drawn_choice_finish());
    expect(sent.markFinished).toHaveBeenCalledWith(
      'a',
      600,
      expect.objectContaining({ positionSeconds: 300 })
    );
  });

  it('finish: one never begun goes back to its start, at a time no clock is ahead of', () => {
    press(m.drawn_choice_finish());
    const was = (sent.markFinished.mock.lastCall as unknown[])[2] as {
      positionSeconds: number;
      updatedAt: string;
    };
    expect(was.positionSeconds).toBe(0);
    expect(Date.parse(was.updatedAt)).toBeLessThan(Date.now() - 3_600_000);
  });

  it('both writes say what they did, with an Undo that takes it back', async () => {
    own();
    for (const [word, write] of [
      [m.drawn_choice_finish(), sent.markFinished],
      [m.drawn_choice_takeout(), sent.removeFromContinue],
    ] as const) {
      const back = vi.fn(async () => true);
      write.mockResolvedValueOnce(back);
      press(word);
      undo();
      await vi.waitFor(() => expect(back).toHaveBeenCalledOnce());
    }
  });

  it('carry on: plays it here; a read is opened at their place', () => {
    own();
    const start = vi.spyOn(player, 'start').mockImplementation(() => {});
    press(m.drawn_carry_on());
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
    press(m.drawn_carry_on(), READ);
    expect(takeReadOn('a')).toBe(0.5);
  });
});

describe('play next', () => {
  const ids = () => player.queue.map(({ id }) => id);
  const playing = () => {
    player.piece = piece('now');
    player.started = true;
  };

  it('can be undone: out again', () => {
    playing();
    player.queue = [piece('b')];
    playNext(piece('a'));
    expect(ids()).toEqual(['a', 'b']);
    undo();
    expect(ids()).toEqual(['b']);
  });

  it('can be undone: back where it stood', () => {
    playing();
    player.queue = [piece('b'), piece('c'), piece('a')];
    playNext(piece('a'));
    expect(ids()).toEqual(['a', 'b', 'c']);
    undo();
    expect(ids()).toEqual(['b', 'c', 'a']);
  });

  it('is not undone once it has played', () => {
    playing();
    player.queue = [piece('b'), piece('a')];
    playNext(piece('a'));
    player.queue = [piece('b')];
    undo();
    expect(ids()).toEqual(['b']);
  });

  it('plays now when nothing is playing, and loses nothing of Up next', () => {
    player.queue = [piece('a'), piece('b')];
    const start = vi.spyOn(player, 'start').mockImplementation(() => {});
    playNext(piece('a'));
    expect(start).toHaveBeenCalled();
    expect(ids()).toEqual(['a', 'b']);
    expect(toast.success).toHaveBeenCalledWith(m.drawn_choice_now());
  });
});
