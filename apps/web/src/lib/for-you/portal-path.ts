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
  dots: PathDot[];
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

export function portalPathOf(dashboard: CourseDashboardData): PortalPath {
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
    const dots = practices.map((practice): PathDot => {
      total += 1;
      if (walked.has(practice.contentId)) {
        stageDone += 1;
        done += 1;
        return 'done';
      }
      // A film or recording by its media, an article by its reading time.
      const length =
        practice.durationSeconds ?? practice.readingSeconds ?? null;
      if (length && length > 0) {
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
    });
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
      dots,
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
