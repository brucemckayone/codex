import type { SavedItem } from '@codex/access';
import { describe, expect, it } from 'vitest';
import type { LibraryItem } from '$lib/collections';
import type { EnrolledCourseSummary } from '$lib/journeys/types';
import { formatDurationHuman } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import {
  everyOf,
  GROUPED,
  headLine,
  LIB_PARTS,
  type LibEntry,
  type LibParts,
  libGroups,
  libHas,
  libHref,
  libraryParts,
  NO_LIB_FILTERS,
  notYetOf,
  orderOf,
  partLine,
  readLibFilters,
  readLibPart,
  refine,
  saidOf,
  whenOf,
} from './parts';

const ORG = 'org-1';
const links = {
  content: (c: LibraryItem['content']) => `/content/${c.slug}`,
  portal: (c: { slug: string }) => `/journeys/${c.slug}/dashboard`,
};

function item(
  id: string,
  over: Omit<Partial<LibraryItem>, 'content'> & {
    content?: Partial<LibraryItem['content']>;
  } = {}
): LibraryItem {
  const { content, ...rest } = over;
  return {
    content: {
      id,
      slug: id,
      title: id,
      description: '',
      thumbnailUrl: null,
      contentType: 'video',
      durationSeconds: 600,
      organizationId: ORG,
      organizationSlug: 'bones',
      categorySlugs: [],
      publishedAt: '2026-06-01T00:00:00.000Z',
      ...content,
    },
    accessType: 'subscription',
    purchase: null,
    progress: null,
    journeys: [],
    ...rest,
  } as LibraryItem;
}

const playing = (position: number, updatedAt: string, over = {}) => ({
  positionSeconds: position,
  durationSeconds: 600,
  completed: false,
  percentComplete: Math.round((position / 600) * 100),
  updatedAt,
  practiceCompletedAt: null,
  dismissedAt: null,
  ...over,
});

function course(
  slug: string | null,
  done: number,
  total: number,
  over: Partial<EnrolledCourseSummary> = {}
): EnrolledCourseSummary {
  return {
    course: {
      id: `c-${slug}`,
      slug,
      title: `Course ${slug}`,
      organizationSlug: 'bones',
      kicker: null,
      lede: null,
      guideName: null,
      coverImageUrl: null,
    },
    enrollment: {
      courseId: `c-${slug}`,
      enrolledAt: '2026-12-01T09:00:00.000Z',
      lastActivityAt: '2026-12-10T09:00:00.000Z',
      completedAt: null,
    },
    enrollmentSource: 'course_purchase',
    progress: {
      done,
      total,
      percent: total ? (done / total) * 100 : 0,
      status:
        done === 0
          ? 'not-started'
          : done >= total
            ? 'completed'
            : 'in-progress',
      lastCompletedAt: null,
      nextPracticeSlug: null,
      nextPracticeTitle: null,
    },
    disputeHold: null,
    ...over,
  } as EnrolledCourseSummary;
}

const saved = (
  id: string,
  savedAt: string,
  over: Partial<LibraryItem['content']> = {}
): SavedItem =>
  ({ savedAt, content: item(id, { content: over }).content }) as SavedItem;

describe('libraryParts: what is yours here, part by part', () => {
  const items = [
    item('a', { progress: playing(120, '2026-12-10T10:00:00.000Z') }),
    item('b', {
      progress: playing(500, '2026-12-12T10:00:00.000Z'),
      content: { contentType: 'audio' },
    }),
    item('done', {
      progress: playing(600, '2026-12-11T10:00:00.000Z', { completed: true }),
    }),
    item('practice', {
      progress: playing(30, '2026-12-01T10:00:00.000Z', {
        practiceCompletedAt: '2026-12-13T08:00:00.000Z',
      }),
    }),
    item('bought', {
      accessType: 'purchased',
      purchase: {
        purchasedAt: '2026-12-02T10:00:00.000Z',
        priceCents: 900,
        disputedAt: null,
      },
      // An article has no media length: its reading time says how long.
      content: {
        contentType: 'written',
        durationSeconds: 0,
        readingSeconds: 360,
      },
    }),
    item('elsewhere', {
      content: { organizationId: 'org-2' },
      progress: playing(60, '2026-12-13T10:00:00.000Z'),
    }),
  ];
  const parts = libraryParts({
    orgId: ORG,
    items,
    saved: [
      saved('s1', '2026-12-01T00:00:00.000Z'),
      saved('s2', '2026-12-05T00:00:00.000Z'),
      saved('s3', '2026-12-06T00:00:00.000Z', { organizationId: 'org-2' }),
    ],
    portals: [
      course('bone-deep', 2, 4),
      course(null, 1, 3),
      course('ended', 3, 3),
    ],
    links,
  });

  it('In progress: what is part-way here, last played first, with the time left and how far', () => {
    expect(parts.progress.map((e) => e.id)).toEqual(['b', 'a']);
    expect(parts.progress[1]).toMatchObject({
      kind: 'video',
      href: '/content/a',
      pct: 20,
      minutes: 8,
      line: m.library_time_remaining({ time: '8 min' }),
    });
    expect(parts.progress[0]?.kind).toBe('audio');
    expect(parts.progress[1]?.published).toBe('2026-06-01T00:00:00.000Z');
  });

  it('Your portals: one with no page is left out; a walked one says Finished and has no bar', () => {
    expect(parts.portals.map((e) => e.id)).toEqual(['c-bone-deep', 'c-ended']);
    expect(parts.portals[0]).toMatchObject({
      kind: 'portal',
      href: '/journeys/bone-deep/dashboard',
      pct: 50,
      line: m.for_you_portal_practices({ done: '2', total: '4' }),
    });
    expect(parts.portals[1]).toMatchObject({
      pct: null,
      done: true,
      line: m.for_you_portal_finished(),
    });
  });

  it('Saved and Bought: this org only, newest first, with their length', () => {
    expect(parts.saved.map((e) => e.id)).toEqual(['s2', 's1']);
    expect(parts.bought.map((e) => [e.id, e.kind, e.line])).toEqual([
      ['bought', 'written', m.card_meta_read_minutes({ minutes: '6' })],
    ]);
  });

  it('History: what you finished here, played to its end or marked done, newest first', () => {
    expect(parts.history.map((e) => [e.id, e.when])).toEqual([
      ['practice', '2026-12-13T08:00:00.000Z'],
      ['done', '2026-12-11T10:00:00.000Z'],
    ]);
    expect(parts.history[0]?.line).toBe(m.yl_line_finished());
  });

  // Codex-4mxee.10.6 (H kit/library.js `lists`, `done`): Finished is
  // History's finished pieces, newest first, each by its length (its kind
  // is the row's icon), so the two can never disagree about a finish.
  it('Finished: what you finished here, newest first, each by its length', () => {
    expect(parts.finished.map((e) => [e.id, e.when])).toEqual(
      parts.history.map((e) => [e.id, e.when])
    );
    expect(parts.finished.map((e) => e.id)).toEqual(['practice', 'done']);
    expect(parts.finished[0]?.line).toBe(formatDurationHuman(600));
  });

  it("Finished sits beside the others, in H's order, and groups by time on its page", () => {
    expect(LIB_PARTS).toEqual([
      'progress',
      'portals',
      'saved',
      'bought',
      'finished',
      'history',
    ]);
    expect(GROUPED.has('finished')).toBe(true);
    expect(readLibPart(new URLSearchParams('part=finished'))).toBe('finished');
  });

  // Codex-4mxee.7.2: "Clear your history" sets the date on each of the org's rows.
  it('History: a finish before you cleared your history leaves it; one after shows again', () => {
    const cleared = '2026-12-12T00:00:00.000Z';
    const after = libraryParts({
      orgId: ORG,
      items: [
        item('before', {
          progress: playing(600, '2026-12-11T10:00:00.000Z', {
            completed: true,
          }),
          historyClearedAt: cleared,
        }),
        item('since', {
          progress: playing(600, '2026-12-13T10:00:00.000Z', {
            completed: true,
          }),
          historyClearedAt: cleared,
        }),
      ],
      saved: [],
      portals: [],
      links,
    });
    expect(after.history.map((e) => e.id)).toEqual(['since']);
    // Finished is drawn from History, so it clears with it (as H's does).
    expect(after.finished.map((e) => e.id)).toEqual(['since']);
  });

  it('a purchase paused by a payment dispute says so in its line, and still opens', () => {
    const paused = libraryParts({
      orgId: ORG,
      items: [
        item('held', {
          accessType: 'purchased',
          purchase: {
            purchasedAt: '2026-12-02T10:00:00.000Z',
            priceCents: 900,
            disputedAt: '2026-12-03T10:00:00.000Z',
          },
        }),
      ],
      saved: [],
      portals: [course('rootwork', 2, 8, { disputeHold: 'purchase_dispute' })],
      links,
    });
    expect(paused.bought[0]).toMatchObject({
      paused: true,
      line: m.access_paused_dispute_label(),
      href: '/content/held',
    });
    expect(paused.portals[0]).toMatchObject({
      paused: true,
      line: m.access_paused_dispute_label(),
    });
  });

  // H's everyOf: what you hold, Finished in it and History (what you
  // opened) left out; here the same pieces either way.
  it('everything is each thing once, what you finished with it; the filters come with six or more', () => {
    expect(everyOf(parts).map((e) => e.key)).toEqual([
      'piece:b',
      'piece:a',
      'portal:c-bone-deep',
      'portal:c-ended',
      'piece:s2',
      'piece:s1',
      'piece:bought',
      'piece:practice',
      'piece:done',
    ]);
    expect(
      everyOf({ ...parts, bought: parts.progress }).filter(
        (e) => e.key === 'piece:b'
      )
    ).toHaveLength(1);
    expect(libHas(parts)).toBe(true);
    expect(
      libHas({ ...parts, saved: [], bought: [], finished: [], history: [] })
    ).toBe(false);
    // History alone is not held: Everything counts Finished, never History twice.
    expect(
      everyOf({ ...parts, finished: [] }).some((e) => e.key === 'piece:done')
    ).toBe(false);
  });
});

const entry = (id: string, over: Partial<LibEntry> = {}): LibEntry => ({
  key: `piece:${id}`,
  id,
  kind: 'video',
  title: id,
  href: `/content/${id}`,
  image: null,
  when: null,
  pct: null,
  line: '',
  minutes: 10,
  published: null,
  topics: [],
  paused: false,
  done: false,
  ...over,
});

describe('the URL: the part you are on, and the filters', () => {
  const url = (search: string) =>
    new URL(`http://bones.lvh.me/library${search}`);

  it('reads a part and the filters, anything else as none', () => {
    expect(readLibPart(url('?part=saved').searchParams)).toBe('saved');
    expect(readLibPart(url('?part=finished').searchParams)).toBe('finished');
    expect(readLibPart(url('?part=watched').searchParams)).toBeNull();
    expect(
      readLibFilters(url('?kind=audio&topic=ritual&ord=az').searchParams)
    ).toEqual({ kind: 'audio', topic: 'ritual', ord: 'az' });
    expect(
      readLibFilters(url('?kind=podcast&ord=newest').searchParams)
    ).toEqual(NO_LIB_FILTERS);
  });

  it('writes them back, leaving defaults out and keeping the filters as the part changes', () => {
    const at = url('?kind=video&utm=x');
    expect(libHref(at, { part: 'progress' })).toBe(
      '/library?kind=video&utm=x&part=progress'
    );
    expect(libHref(url('?part=progress&kind=video'), { part: null })).toBe(
      '/library?kind=video'
    );
    expect(
      libHref(url('?part=history'), {
        filters: { kind: null, topic: 'ritual', ord: 'recent' },
      })
    ).toBe('/library?part=history&topic=ritual');
  });
});

describe('filters: each choice counts what it would leave', () => {
  const scope = [
    entry('a', { topics: ['ritual'], minutes: 30 }),
    entry('b', { kind: 'audio', topics: ['ritual', 'healing'], minutes: 5 }),
    entry('c', { kind: 'portal', key: 'portal:c', minutes: null }),
  ];

  it('kinds and topics, All first, in the curator order, each counting with the other on', () => {
    const g = libGroups(scope, { kind: null, topic: 'ritual', ord: 'recent' }, [
      'healing',
      'ritual',
    ]);
    expect(g.kind.map((c) => [c.value, c.count, c.pressed])).toEqual([
      [null, 2, true],
      ['video', 1, false],
      ['audio', 1, false],
      ['portal', 0, false],
    ]);
    expect(g.topic.map((c) => [c.value, c.count, c.pressed])).toEqual([
      [null, 3, false],
      ['healing', 1, false],
      ['ritual', 2, true],
    ]);
    expect(g.ord.map((c) => c.value)).toEqual(['recent', 'new', 'short', 'az']);
  });

  it('no Kind group with one kind, no Topic group with one topic', () => {
    const g = libGroups(
      [entry('a', { topics: ['ritual'] }), entry('b', { topics: ['ritual'] })],
      NO_LIB_FILTERS,
      []
    );
    expect(g.kind).toEqual([]);
    expect(g.topic).toEqual([]);
  });

  it('Newest is when each was published, one with no date last', () => {
    const list = [
      entry('old', { published: '2026-01-01T00:00:00.000Z' }),
      entry('none', { published: null }),
      entry('new', { published: '2026-12-01T00:00:00.000Z' }),
    ];
    expect(orderOf('new', list).map((e) => e.id)).toEqual([
      'new',
      'old',
      'none',
    ]);
    expect(saidOf({ kind: null, topic: null, ord: 'new' }, () => null)).toBe(
      'newest first'
    );
  });

  it('Shortest is what is left, a thing with no length last; A to Z by title', () => {
    expect(orderOf('short', scope).map((e) => e.id)).toEqual(['b', 'a', 'c']);
    expect(
      orderOf('az', [entry('zen'), entry('amber')]).map((e) => e.id)
    ).toEqual(['amber', 'zen']);
  });

  it('a short library has no filters, so none apply', () => {
    const f = { kind: 'audio' as const, topic: null, ord: 'az' as const };
    expect(refine(scope, f, true).map((e) => e.id)).toEqual(['b']);
    expect(refine(scope, f, false).map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('words', () => {
  const none: LibParts = {
    progress: [],
    portals: [],
    saved: [],
    bought: [],
    finished: [],
    history: [],
  };

  it('the head says what each part holds, Finished as finished', () => {
    expect(
      headLine({
        ...none,
        progress: [entry('a'), entry('b')],
        portals: [entry('p')],
        finished: [entry('h')],
        history: [entry('h')],
      })
    ).toBe('2 in progress, 1 portal, 1 finished.');
    expect(headLine(none)).toBe(m.yl_head_none());
  });

  it("a part's own page counts its things, or says it has none", () => {
    expect(partLine({ ...none, saved: [entry('a')] }, 'saved')).toBe(
      '1 thing.'
    );
    expect(partLine(none, 'bought')).toBe(m.yl_none_bought());
  });

  it('Not here yet: the parts known to be empty, History aside', () => {
    const known = new Set([
      'progress',
      'portals',
      'bought',
      'finished',
      'history',
    ] as const);
    expect(notYetOf({ ...none, progress: [entry('a')] }, known)).toEqual([
      'portals',
      'bought',
      'finished',
    ]);
  });

  it('Finished has its own words: its name, none yet, and how a thing gets there', () => {
    expect(partLine(none, 'finished')).toBe('Nothing finished yet.');
    expect(
      partLine({ ...none, finished: [entry('a'), entry('b')] }, 'finished')
    ).toBe('2 things.');
  });

  it('what the filters leave, in words', () => {
    expect(
      saidOf({ kind: 'video', topic: 'ritual', ord: 'az' }, () => 'Ritual')
    ).toBe('videos in Ritual, A to Z');
    expect(saidOf({ kind: null, topic: null, ord: 'short' }, () => null)).toBe(
      'shortest first'
    );
  });

  it('a stretch of time: this week, last week, earlier', () => {
    const now = Date.parse('2026-12-14T12:00:00.000Z');
    expect(whenOf('2026-12-13T12:00:00.000Z', now)).toBe('week');
    expect(whenOf('2026-12-05T12:00:00.000Z', now)).toBe('lastWeek');
    expect(whenOf('2026-11-01T12:00:00.000Z', now)).toBe('earlier');
    expect(whenOf(null, now)).toBeNull();
  });
});
