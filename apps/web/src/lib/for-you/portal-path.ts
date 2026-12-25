/**
 * Your portal's path on For you (Codex-4mxee.5; prototype H, kit/portal.js
 * `pathOf` and `pathCard`): the portal's stages, how far the person is in
 * each, and the next practice, read from the portal's dashboard (its
 * curriculum and this person's completions). Pure, so it is tested without a
 * browser or a worker.
 */
import type {
  CourseDashboardData,
  PracticeContentType,
} from '$lib/journeys/types';

/** A practice's mark in its stage: walked, the next one, or still to come. */
export type PathDot = 'done' | 'next' | 'later';

/**
 * One practice in its stage, as a pressed stage lists it (H kit/portal.js
 * `row`): where it falls on the whole path, its state and its length.
 */
export interface PortalPathPractice {
  /** Its place on the whole path, from 0 (H's `x.n`). */
  n: number;
  contentId: string;
  slug: string | null;
  title: string;
  contentType: PracticeContentType;
  /** A film or recording by its media, an article by its reading time. */
  seconds: number | null;
  state: PathDot;
}

export interface PortalPathStage {
  id: string;
  /** H's numeral: I, II, III. */
  numeral: string;
  name: string;
  gloss: string | null;
  done: number;
  total: number;
  /** Walked, holds the next practice, or still to come. */
  state: 'done' | 'now' | 'later';
  /** Its practices' states, one dot each. */
  dots: PathDot[];
  /** Its practices, in order: what a pressed stage opens. */
  practices: PortalPathPractice[];
}

export interface PortalPathNext {
  contentId: string;
  slug: string | null;
  title: string;
  contentType: PracticeContentType;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
  stageNumeral: string;
  stageName: string;
  stageGloss: string | null;
}

export interface PortalPath {
  stages: PortalPathStage[];
  done: number;
  total: number;
  /** What is left, in minutes; null when a practice still to do has no length. */
  minutesLeft: number | null;
  next: PortalPathNext | null;
}

const NUMERALS: [number, string][] = [
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

/** A stage's numeral as H writes it (I, II … XXXIX, XL and on). */
export function romanOf(n: number): string {
  let out = '';
  let left = n;
  for (const [value, numeral] of NUMERALS) {
    while (left >= value) {
      out += numeral;
      left -= value;
    }
  }
  return out;
}

type DashboardPractice =
  CourseDashboardData['stages'][number]['practices'][number];

/** A practice's length in seconds: its media's, else its reading time. */
function lengthOf(practice: DashboardPractice): number | null {
  const length = practice.durationSeconds ?? practice.readingSeconds ?? null;
  return length && length > 0 ? length : null;
}

export function portalPathOf(
  dashboard: Pick<CourseDashboardData, 'stages' | 'completions'>
): PortalPath {
  const walked = new Set(dashboard.completions.map((c) => c.contentId));
  const stages = [...dashboard.stages].sort(
    (a, b) => a.sortOrder - b.sortOrder
  );

  let next: PortalPathNext | null = null;
  let done = 0;
  let total = 0;
  let secondsLeft = 0;
  let lengthKnown = true;

  const out = stages.map((stage, index): PortalPathStage => {
    const numeral = romanOf(index + 1);
    const practices = [...stage.practices].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    let stageDone = 0;
    let holdsNext = false;
    const stateOf = (practice: DashboardPractice): PathDot => {
      if (walked.has(practice.contentId)) {
        stageDone += 1;
        done += 1;
        return 'done';
      }
      // A film or recording by its media, an article by its reading time.
      const length = lengthOf(practice);
      if (length) {
        secondsLeft += length;
      } else {
        lengthKnown = false;
      }
      if (next) return 'later';
      holdsNext = true;
      next = {
        contentId: practice.contentId,
        slug: practice.slug,
        title: practice.title,
        contentType: practice.contentType,
        durationSeconds: practice.durationSeconds,
        thumbnailUrl: practice.thumbnailUrl,
        stageNumeral: numeral,
        stageName: stage.name,
        stageGloss: stage.gloss,
      };
      return 'next';
    };
    const listed = practices.map(
      (practice): PortalPathPractice => ({
        n: total++,
        contentId: practice.contentId,
        slug: practice.slug,
        title: practice.title,
        contentType: practice.contentType,
        seconds: lengthOf(practice),
        state: stateOf(practice),
      })
    );
    return {
      id: stage.id,
      numeral,
      name: stage.name,
      gloss: stage.gloss,
      done: stageDone,
      total: practices.length,
      state:
        practices.length > 0 && stageDone === practices.length
          ? 'done'
          : holdsNext
            ? 'now'
            : 'later',
      dots: listed.map((practice) => practice.state),
      practices: listed,
    };
  });

  return {
    stages: out,
    done,
    total,
    minutesLeft: lengthKnown ? Math.round(secondsLeft / 60) : null,
    next,
  };
}
