/**
 * The inside of a portal's model (Codex-4mxee.11.1, 11.2; prototype H
 * `kit/portalspace.js`): its path, where it opens, and its words.
 */
import { describe, expect, it } from 'vitest';
import type { CourseDashboardData } from '$lib/journeys/types';
import { hours } from '../hours';
import {
  daysAway,
  doneLine,
  homeWay,
  insidePathOf,
  kindLen,
  landOf,
  mapCount,
  nextWord,
  numeralWidth,
  partOf,
  progressParts,
  rowTag,
  sideCount,
  thenOf,
  whyOf,
} from './model';

const practice = (
  id: string,
  title: string,
  contentType: 'video' | 'audio' | 'written',
  sortOrder: number,
  seconds: number | null
) => ({
  contentId: id,
  slug: id,
  title,
  contentType,
  durationSeconds: contentType === 'written' ? null : seconds,
  readingSeconds: contentType === 'written' ? seconds : null,
  thumbnailUrl: `https://cdn.test/${id}.jpg`,
  sortOrder,
});

/** Three stages, five practices: H's The Descent, smaller. */
function dashboard(done: string[] = []): CourseDashboardData {
  return {
    course: {
      id: 'c1',
      slug: 'bone-deep',
      title: 'Bone Deep',
      organizationSlug: 'obb',
      lede: 'Down and back.',
    },
    enrollment: {
      courseId: 'c1',
      enrolledAt: '2026-12-01T00:00:00Z',
      lastActivityAt: null,
      completedAt: null,
    },
    stages: [
      // Out of order on purpose: the path reads by sortOrder.
      {
        id: 's2',
        name: 'Listening',
        gloss: 'What the tissue says.',
        sortOrder: 2,
        practices: [practice('p3', 'Ocean breath', 'audio', 0, 960)],
      },
      {
        id: 's1',
        name: 'Arriving',
        gloss: 'Settling in.',
        sortOrder: 1,
        practices: [
          practice('p2', 'Tuning fork', 'audio', 1, 660),
          practice('p1', 'Vibration', 'written', 0, 300),
        ],
      },
      {
        id: 's3',
        name: '',
        gloss: null,
        sortOrder: 3,
        practices: [
          practice('p4', 'Reading the body', 'written', 0, 420),
          practice('p5', 'Moving', 'video', 1, 1320),
        ],
      },
    ],
    completions: done.map((contentId) => ({
      contentId,
      completedAt: '2026-12-10T00:00:00Z',
      source: 'manual' as const,
    })),
  };
}

describe('insidePathOf', () => {
  it('reads the stages and practices in order, numbered on the whole path', () => {
    const path = insidePathOf(dashboard(), new Set());
    expect(path.stages.map((s) => s.num)).toEqual(['I', 'II', 'III']);
    expect(path.list.map((x) => [x.n, x.title, x.stage])).toEqual([
      [0, 'Vibration', 0],
      [1, 'Tuning fork', 0],
      [2, 'Ocean breath', 1],
      [3, 'Reading the body', 2],
      [4, 'Moving', 2],
    ]);
    expect(path.list.map((x) => x.kind)).toEqual([
      'article',
      'audio',
      'audio',
      'article',
      'video',
    ]);
    expect(path.list[0].image).toBe('https://cdn.test/p1.jpg');
  });

  it('counts what is done from the set it is given, not the read alone', () => {
    const path = insidePathOf(dashboard(['p1']), new Set(['p1', 'p2']));
    expect(path.done).toBe(2);
    expect(path.total).toBe(5);
    expect(path.percent).toBe(40);
    expect(path.next?.title).toBe('Ocean breath');
    expect(path.stages[0].state).toBe('done');
    expect(path.stages[1].state).toBe('now');
    expect(path.list[2].state).toBe('next');
    expect(path.list[3].state).toBe('later');
  });

  it('knows a stage with no name of its own', () => {
    const path = insidePathOf(dashboard(), new Set());
    expect(path.stages[0].named).toBe(true);
    expect(path.stages[2].named).toBe(false);
  });

  it('is finished with every practice done, and has no next', () => {
    const path = insidePathOf(
      dashboard(),
      new Set(['p1', 'p2', 'p3', 'p4', 'p5'])
    );
    expect(path.finished).toBe(true);
    expect(path.next).toBeNull();
    expect(path.minLeft).toBe(0);
  });

  it('adds up what is left in minutes, and a stage its own length', () => {
    const path = insidePathOf(dashboard(), new Set(['p1']));
    // 660 + 960 + 420 + 1320 seconds
    expect(path.minLeft).toBe(56);
    expect(path.stages[0].minutes).toBe(16);
  });
});

describe('landOf: it opens where you are (H landOf, the owner 2026-12-02)', () => {
  it('opens on the portal’s home just bought', () => {
    const path = insidePathOf(dashboard(), new Set());
    expect(landOf(path, null)).toEqual({ kind: 'home' });
  });

  it('opens on the practice you are partway through, even the first', () => {
    const path = insidePathOf(dashboard(), new Set());
    expect(landOf(path, { n: 0, pct: 40 })).toEqual({ kind: 'practice', n: 0 });
  });

  it('opens on your next practice once you have begun', () => {
    const path = insidePathOf(dashboard(), new Set(['p1', 'p2']));
    expect(landOf(path, null)).toEqual({ kind: 'practice', n: 2 });
  });

  it('opens on the home with every stage walked, partway or not', () => {
    const path = insidePathOf(
      dashboard(),
      new Set(['p1', 'p2', 'p3', 'p4', 'p5'])
    );
    expect(landOf(path, { n: 4, pct: 50 })).toEqual({ kind: 'home' });
  });
});

describe('partOf: partway through your next practice', () => {
  const path = insidePathOf(dashboard(), new Set(['p1', 'p2']));

  it('is partway past 2% and short of 95% of its length (the Resume from rule)', () => {
    expect(partOf(path, 384)).toEqual({ n: 2, pct: 40 });
  });

  it('is not partway barely begun, nearly done, or with no length', () => {
    expect(partOf(path, 10)).toBeNull();
    expect(partOf(path, 950)).toBeNull();
    expect(partOf(path, 0)).toBeNull();
    const noNext = insidePathOf(
      dashboard(),
      new Set(['p1', 'p2', 'p3', 'p4', 'p5'])
    );
    expect(partOf(noNext, 100)).toBeNull();
  });
});

describe('the words', () => {
  it('hours as H writes them', () => {
    expect(hours(35)).toBe('35 min');
    expect(hours(60)).toBe('1 h');
    expect(hours(138)).toBe('2 h 18 min');
  });

  it('progress in two parts, each kept whole; one part when lengths are unknown', () => {
    expect(progressParts(insidePathOf(dashboard(), new Set(['p1'])))).toEqual([
      '1 of 5 practices',
      'about 56 min to go',
    ]);
    const unknown = dashboard();
    unknown.stages[0].practices[0].durationSeconds = null;
    expect(progressParts(insidePathOf(unknown, new Set()))).toEqual([
      '0 of 5 practices',
      null,
    ]);
    expect(
      progressParts(
        insidePathOf(dashboard(), new Set(['p1', 'p2', 'p3', 'p4', 'p5']))
      )
    ).toEqual(['All 5 practices walked', null]);
  });

  it('a practice’s kind and length', () => {
    const path = insidePathOf(dashboard(), new Set());
    expect(kindLen(path.list[0])).toBe('Reading · 5 min');
    expect(kindLen(path.list[1])).toBe('Recording · 11 min');
    expect(kindLen(path.list[4])).toBe('Video · 22 min');
  });

  it('a row’s tag: done, partway with its time left, next, or nothing', () => {
    const path = insidePathOf(dashboard(), new Set(['p1', 'p2']));
    expect(rowTag(path.list[0], null)).toBe('Done');
    expect(rowTag(path.list[2], { n: 2, pct: 40 })).toBe('10 min left');
    expect(rowTag(path.list[2], null)).toBe('Next');
    expect(rowTag(path.list[3], null)).toBe('');
  });

  it('a stage’s count in the side, and on the home’s map', () => {
    const path = insidePathOf(dashboard(), new Set(['p1', 'p2']));
    expect(sideCount(path.stages[0])).toBe('Walked');
    expect(sideCount(path.stages[2])).toBe('0 of 2');
    expect(mapCount(path.stages[0])).toBe('Walked · 2 practices');
    expect(mapCount(path.stages[1])).toBe('0 of 1 practice · 16 min');
  });

  it('why this one, and what comes after it', () => {
    const path = insidePathOf(dashboard(), new Set());
    expect(whyOf(path, path.list[0])).toBe('It is where the path begins.');
    expect(whyOf(path, path.list[2])).toBe(
      'Arriving is walked, and Listening begins with it.'
    );
    expect(whyOf(path, path.list[1])).toBe(
      'It is the last practice of Arriving.'
    );
    expect(thenOf(path, path.list[0])).toBe('Then Tuning fork.');
    expect(thenOf(path, path.list[1])).toBe(
      'Then Stage II, Listening begins, with Ocean breath.'
    );
    expect(thenOf(path, path.list[2])).toBe(
      'Then Stage III begins, with Reading the body.'
    );
    expect(thenOf(path, path.list[4])).toBe('Then the end of the path.');
  });

  it('the next button’s words: within a stage, or on to the next stage', () => {
    const path = insidePathOf(dashboard(), new Set());
    expect(nextWord(path, path.list[0])).toBe('Next: Tuning fork');
    expect(nextWord(path, path.list[1])).toBe('Go on to Listening');
    expect(nextWord(path, path.list[2])).toBe('Go on to Stage III');
    expect(nextWord(path, path.list[4])).toBeNull();
  });

  it('the done line: what is done, and a stage or the whole path walked', () => {
    const path = insidePathOf(dashboard(), new Set(['p1', 'p2']));
    expect(doneLine(path, path.list[1])).toBe(
      'Done: Tuning fork. Arriving is walked.'
    );
    const mid = insidePathOf(dashboard(), new Set(['p1']));
    expect(doneLine(mid, mid.list[0])).toBe('Done: Vibration.');
    const all = insidePathOf(
      dashboard(),
      new Set(['p1', 'p2', 'p3', 'p4', 'p5'])
    );
    expect(doneLine(all, all.list[4])).toBe(
      'Done: Moving. That is the whole path walked.'
    );
  });
});

describe('homeWay: the home’s way in', () => {
  it('Start here, just bought: Begin, or Start reading for a reading', () => {
    expect(homeWay(insidePathOf(dashboard(), new Set()), null, false)).toEqual({
      over: 'Start here',
      cta: 'Start reading',
      to: 0,
    });
  });

  it('partway: Continue where you left off, or Welcome back after days away', () => {
    const path = insidePathOf(dashboard(), new Set(['p1', 'p2']));
    expect(homeWay(path, { n: 2, pct: 40 }, false)).toEqual({
      over: 'Continue where you left off',
      cta: 'Keep listening',
      to: 2,
    });
    expect(homeWay(path, { n: 2, pct: 40 }, true).over).toBe('Welcome back');
  });

  it('your next practice, and every stage walked', () => {
    const path = insidePathOf(dashboard(), new Set(['p1', 'p2']));
    expect(homeWay(path, null, false)).toEqual({
      over: 'Your next practice',
      cta: 'Play next',
      to: 2,
    });
    const all = insidePathOf(
      dashboard(),
      new Set(['p1', 'p2', 'p3', 'p4', 'p5'])
    );
    expect(homeWay(all, null, false)).toEqual({
      over: 'Every stage walked',
      cta: 'Walk it again',
      to: 0,
    });
  });
});

describe('numeralWidth: the numerals’ column, as wide as the widest', () => {
  it('measures each numeral in its own em, so III and VIII never touch the name', () => {
    expect(numeralWidth([{ num: 'I' }, { num: 'II' }, { num: 'III' }])).toBe(
      '1.16em'
    );
    expect(numeralWidth([{ num: 'VIII' }])).toBe('1.90em');
  });
});

describe('daysAway: Welcome back after two days or more', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  it('counts whole days since your last activity in the portal', () => {
    expect(daysAway('2026-12-12T11:00:00Z', now)).toBe(4);
  });
  it('is nothing under two days, or with no activity yet', () => {
    expect(daysAway('2026-12-15T09:00:00Z', now)).toBeNull();
    expect(daysAway(null, now)).toBeNull();
  });
});
