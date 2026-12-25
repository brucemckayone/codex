/** The drawn Library's own rules: where a thing stands, what the whole of it is, and what is said of it. */
import { describe, expect, it } from 'vitest';
import type { LibraryItem } from '$lib/collections';
import type { LibSource } from '$lib/library/parts';
import * as m from '$paraglide/messages';
import { wordsIn } from '../filter/find';
import {
  behindOf,
  choicesIn,
  drawnParts,
  type Held,
  heldAs,
  onceOf,
  saidOf,
  sift,
} from './shelf';
import { failedSays, thingsOf, treeSays } from './words';

const ORG = 'org-1';
const day = (n: number) =>
  `2026-12-${String(n).padStart(2, '0')}T10:00:00.000Z`;
const PLAYED = {
  positionSeconds: 120,
  durationSeconds: 600,
  completed: false,
  percentComplete: 20,
  updatedAt: day(20),
  practiceCompletedAt: null,
  dismissedAt: null,
};
type Over = Omit<Partial<LibraryItem>, 'content'> & {
  content?: Partial<LibraryItem['content']>;
};
const item = (id: string, { content, ...over }: Over = {}): LibraryItem =>
  ({
    content: {
      id,
      slug: id,
      title: `Piece ${id}`,
      description: '',
      thumbnailUrl: null,
      contentType: 'video',
      durationSeconds: 600,
      organizationId: ORG,
      organizationSlug: 'marrow',
      categorySlugs: [],
      publishedAt: day(1),
      ...content,
    },
    accessType: 'free',
    purchase: null,
    progress: null,
    journeys: [],
    ...over,
  }) as LibraryItem;
const source = (
  items: LibraryItem[],
  over: Partial<LibSource> = {}
): LibSource => ({
  orgId: ORG,
  items,
  saved: [],
  portals: [],
  links: {
    content: (c) => `/content/${c.slug}`,
    portal: (c) => `/journeys/${c.slug}`,
  },
  ...over,
});
const ids = (list: readonly { id: string }[]) => list.map((entry) => entry.id);
const heldIds = (list: readonly Held[]) => list.map((held) => held.entry.id);
const NO = { kind: null, topic: null, ord: 'recent' } as const;
const noTopic = () => null;

describe('where a thing stands', () => {
  it('ticked and never played, it is finished, and in History', () => {
    const parts = drawnParts(source([item('read')]), [
      { contentId: 'read', practiceCompletedAt: day(21) },
    ]);
    expect(ids(parts.finished)).toEqual(['read']);
    expect(ids(parts.history)).toEqual(['read']);
    expect(parts.finished[0]?.when).toBe(day(21));
    expect(parts.progress).toEqual([]);
  });

  it('the row’s own date stands before this browser’s', () => {
    const own = item('a', {
      progress: { ...PLAYED, practiceCompletedAt: day(10) },
    });
    const parts = drawnParts(source([own]), [
      { contentId: 'a', practiceCompletedAt: day(21) },
    ]);
    expect(parts.finished[0]?.when).toBe(day(10));
  });

  it('taken off For you’s list, it is still under way here', () => {
    const parts = drawnParts(
      source([item('a', { progress: { ...PLAYED, dismissedAt: day(21) } })]),
      []
    );
    expect(ids(parts.progress)).toEqual(['a']);
  });

  it('History cleared, what they finished stays in Finished', () => {
    const done = { ...PLAYED, completed: true };
    const parts = drawnParts(
      source([
        item('before', {
          progress: { ...done, updatedAt: day(10) },
          historyClearedAt: day(15),
        }),
        item('after', {
          progress: { ...done, updatedAt: day(18) },
          historyClearedAt: day(15),
        }),
      ]),
      []
    );
    expect(ids(parts.finished)).toEqual(['after', 'before']);
    expect(ids(parts.history)).toEqual(['after']);
  });
});

describe('the whole library as one list', () => {
  const parts = drawnParts(
    source(
      [
        item('begun', { progress: PLAYED }),
        item('kept', {
          accessType: 'purchased',
          purchase: { purchasedAt: day(22), priceCents: 900, disputedAt: null },
        }),
        item('both', {
          accessType: 'purchased',
          purchase: { purchasedAt: day(2), priceCents: 900, disputedAt: null },
          progress: { ...PLAYED, completed: true, updatedAt: day(21) },
        }),
      ],
      { saved: [{ savedAt: day(23), content: item('begun').content }] }
    ),
    []
  );

  it('has everything in it once, by what they did with it last, the most recent first', () => {
    const once = onceOf(parts);
    expect(once.map(({ entry, as }) => `${entry.id}:${as}`)).toEqual([
      'kept:bought',
      'both:finished',
      'begun:progress',
    ]);
  });

  it('is sifted by words, by a choice, and by both', () => {
    const list = heldAs(
      drawnParts(
        source([
          item('cacao', {
            progress: PLAYED,
            content: { title: 'Ceremonial Cacao', categorySlugs: ['ritual'] },
          }),
          item('ocean', {
            progress: PLAYED,
            content: { title: 'Ocean Breath', contentType: 'audio' },
          }),
        ]),
        []
      ),
      'progress'
    );
    expect(heldIds(sift(list, wordsIn('cer'), NO, noTopic))).toEqual(['cacao']);
    expect(
      heldIds(
        sift(list, wordsIn('ritual'), NO, (s) =>
          s === 'ritual' ? 'Ritual' : null
        )
      )
    ).toEqual(['cacao']);
    expect(heldIds(sift(list, [], { ...NO, kind: 'audio' }, noTopic))).toEqual([
      'ocean',
    ]);
    expect(
      sift(list, wordsIn('cer'), { ...NO, kind: 'audio' }, noTopic)
    ).toEqual([]);
    expect(heldIds(sift(list, [], { ...NO, ord: 'az' }, noTopic))).toEqual([
      'cacao',
      'ocean',
    ]);
  });
});

describe('what there is to choose from', () => {
  const list = heldAs(
    drawnParts(
      source([
        item('a', {
          progress: PLAYED,
          content: { categorySlugs: ['ritual', 'sound'] },
        }),
        item('b', {
          progress: PLAYED,
          content: { contentType: 'audio', categorySlugs: ['sound'] },
        }),
      ]),
      []
    ),
    'progress'
  );
  const said = (
    counted: readonly { value: string; count: number; on: boolean }[]
  ) =>
    counted.map(
      ({ value, count, on }) => `${value} ${count}${on ? ' on' : ''}`
    );

  it('is what the list holds, in the curator’s order, each with what it would leave', () => {
    const { kinds, topics } = choicesIn(list, NO, [
      'sound',
      'breath',
      'ritual',
    ]);
    expect(said(kinds)).toEqual(['video 1', 'audio 1']);
    expect(said(topics)).toEqual(['sound 2', 'ritual 1']);
  });
  it('counts one choice with the other as it is', () => {
    const { kinds } = choicesIn(list, { ...NO, topic: 'ritual' }, []);
    expect(said(kinds)).toEqual(['video 1', 'audio 0']);
  });
  it('is nothing where there is one of a kind, unless it is on', () => {
    expect(choicesIn(list.slice(0, 1), NO, []).kinds).toEqual([]);
    expect(
      said(choicesIn(list.slice(0, 1), { ...NO, kind: 'audio' }, []).kinds)
    ).toEqual(['video 1', 'audio 0 on']);
  });
});

describe('what is said of a thing', () => {
  const say = (
    it: LibraryItem,
    as: Held['as'],
    over: Partial<Parameters<typeof saidOf>[2]> = {}
  ) => {
    const parts = drawnParts(source([it]), []);
    const [held] = heldAs(parts, as);
    const behind = behindOf([it], []).get(it.content.id);
    if (!held || !behind) throw new Error('not there');
    return saidOf(held, behind, { begun: false, finished: null, ...over });
  };

  it('says its kind first, and how far they are', () => {
    expect(
      say(item('a', { progress: PLAYED }), 'progress', { begun: true })
    ).toEqual({
      say: 'Film, 8 min left',
      at: 0.2,
      done: false,
    });
    const noLength = item('a', {
      content: { durationSeconds: 0 },
      progress: { ...PLAYED, durationSeconds: 0, percentComplete: 0 },
    });
    expect(say(noLength, 'progress', { begun: true }).say).toBe(
      'Film. Just begun'
    );
  });

  it('finished, it says when, with a tick', () => {
    const done = item('a', { progress: { ...PLAYED, completed: true } });
    const said = say(done, 'finished', { finished: new Date().toISOString() });
    expect(said.done).toBe(true);
    expect(said.say).toMatch(/^Film, 10 min\. Finished /);
  });

  it('paused by a payment question, it says so and nothing of how far', () => {
    const paused = item('a', {
      accessType: 'purchased',
      purchase: { purchasedAt: day(2), priceCents: 900, disputedAt: day(3) },
    });
    expect(say(paused, 'bought').say).toBe(`Film. ${m.drawn_held()}`);
  });

  it('says which part it is of only where every part is in one list', () => {
    const kept = item('a', {
      accessType: 'purchased',
      purchase: { purchasedAt: day(2), priceCents: 900, disputedAt: null },
    });
    expect(say(kept, 'bought').say).toBe('Film, 10 min');
    expect(say(kept, 'bought', { mixed: true }).say).toBe(
      'Film, 10 min. Yours to keep'
    );
  });
});

describe('the words', () => {
  it('count the tree’s rings, up to ten in words', () => {
    expect(treeSays(0, undefined)).toBe(m.drawn_library_tree_none());
    expect(treeSays(1, 'Held')).toBe('Your tree has one ring. It is for Held.');
    expect(treeSays(5, 'Held')).toContain('five rings');
    expect(treeSays(24, 'Held')).toContain('24 rings');
  });
  it('say what was found, in its kind', () => {
    expect(thingsOf('video', 2)).toBe('two films');
    expect(thingsOf(null, 1)).toBe('one thing');
    expect(thingsOf('audio', 5, true)).toBe('5 recordings');
  });
  it('name the parts that could not be read, or the whole of it', () => {
    expect(failedSays([])).toBeNull();
    expect(failedSays(['portals'])).toContain('Your portals');
    expect(failedSays(['portals', 'saved'])).toContain(
      'Your portals and Saved'
    );
    expect(failedSays(['progress', 'bought', 'finished', 'history'])).toBe(
      m.drawn_library_failed()
    );
  });
});
