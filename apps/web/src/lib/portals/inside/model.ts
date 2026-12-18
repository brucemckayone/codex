/**
 * The inside of a portal (Codex-4mxee.11.1, 11.2; prototype H round P8,
 * `kit/portalspace.js`): its path, where it opens, and its words. Pure, so
 * the page, its server load and its tests all read the same answers.
 *
 * The path is For you's (`portalPathOf`): Your portal and the inside always
 * agree on what is next. This adds what the inside draws on top of it: every
 * practice's picture and minutes, each stage's own length, whether a stage
 * has a name of its own, and the words H writes for all of it.
 */
import { portalPathOf } from '$lib/for-you/portal-path';
import type { CourseDashboardData } from '$lib/journeys/types';

/** A practice's kind, as H names them (a written practice is a reading). */
export type InsideKind = 'video' | 'audio' | 'article';

export interface InsidePractice {
  /** Its place on the whole path, from 0 (H's `x.n`). */
  n: number;
  contentId: string;
  slug: string | null;
  title: string;
  kind: InsideKind;
  /** A film or recording by its media, a reading by its reading time. */
  seconds: number | null;
  /** The same, in whole minutes (at least 1), as H's `x.min`. */
  minutes: number | null;
  image: string | null;
  /** Its stage's index. */
  stage: number;
  state: 'done' | 'next' | 'later';
}

export interface InsideStage {
  i: number;
  /** H's numeral: I, II, III. */
  num: string;
  name: string;
  /** It has a name of its own (H: Thirteen Moons' stages have none). */
  named: boolean;
  gloss: string | null;
  practices: InsidePractice[];
  done: number;
  total: number;
  /** Its practices' length in minutes, when every one has a length. */
  minutes: number | null;
  state: 'done' | 'now' | 'later';
}

export interface InsidePath {
  stages: InsideStage[];
  /** Every practice, in order (H's `pa.list`). */
  list: InsidePractice[];
  done: number;
  total: number;
  /** 0 to 100. */
  percent: number;
  finished: boolean;
  next: InsidePractice | null;
  /** What is left, in minutes; null when a practice still to do has no length. */
  minLeft: number | null;
}

/** Partway through a practice: its place, and how far (0 to 100). */
export interface Part {
  n: number;
  pct: number;
}

/** Where the inside shows: its home, or a practice. */
export type InsideView = { kind: 'home' } | { kind: 'practice'; n: number };

const toMinutes = (seconds: number | null): number | null =>
  seconds && seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : null;

/**
 * The path, with what is done taken from `done` (the server's completions
 * and this browser's own, read by the page), not the read alone.
 */
export function insidePathOf(
  dashboard: CourseDashboardData,
  done: ReadonlySet<string>
): InsidePath {
  const pictures = new Map<string, string | null>();
  for (const stage of dashboard.stages)
    for (const p of stage.practices) pictures.set(p.contentId, p.thumbnailUrl);
  const base = portalPathOf({
    ...dashboard,
    completions: [...done].map((contentId) => ({
      contentId,
      completedAt: '',
      source: 'manual' as const,
    })),
  });
  const list: InsidePractice[] = [];
  const stages = base.stages.map((s, i): InsideStage => {
    const practices = s.practices.map(
      (p): InsidePractice => ({
        n: p.n,
        contentId: p.contentId,
        slug: p.slug,
        title: p.title,
        kind: p.contentType === 'written' ? 'article' : p.contentType,
        seconds: p.seconds,
        minutes: toMinutes(p.seconds),
        image: pictures.get(p.contentId) ?? null,
        stage: i,
        state: p.state,
      })
    );
    list.push(...practices);
    const known = practices.every((p) => p.seconds);
    const seconds = practices.reduce((sum, p) => sum + (p.seconds ?? 0), 0);
    return {
      i,
      num: s.numeral,
      name: s.name,
      named: s.name.trim().length > 0,
      gloss: s.gloss,
      practices,
      done: s.done,
      total: s.total,
      minutes: known && seconds > 0 ? toMinutes(seconds) : null,
      state: s.state,
    };
  });
  const next = list.find((p) => p.state === 'next') ?? null;
  return {
    stages,
    list,
    done: base.done,
    total: base.total,
    percent: base.total ? Math.round((base.done / base.total) * 100) : 0,
    finished: base.total > 0 && base.done === base.total,
    next,
    minLeft: base.minutesLeft,
  };
}

/**
 * Partway through your next practice: past 2% and short of 95% of its
 * length, the piece page's Resume from rule (`resumeSeconds`). Barely begun
 * or nearly done is not partway, as it does not resume.
 */
export function partOf(path: InsidePath, positionSeconds: number): Part | null {
  const x = path.next;
  if (!x?.seconds || positionSeconds <= 0) return null;
  const pct = Math.round((positionSeconds / x.seconds) * 100);
  return pct > 2 && pct < 95 ? { n: x.n, pct } : null;
}

/**
 * Where it opens (H `landOf`; the owner, 2026-12-02): where you are, partway
 * or your next; just bought, or with every stage walked, its home.
 */
export function landOf(path: InsidePath, part: Part | null): InsideView {
  if (path.finished) return { kind: 'home' };
  if (part) return { kind: 'practice', n: part.n };
  if (path.done === 0 || !path.next) return { kind: 'home' };
  return { kind: 'practice', n: path.next.n };
}

// ── The words (H's, word for word) ─────────────────────────────────────────

const KIND: Record<InsideKind, string> = {
  video: 'Video',
  audio: 'Recording',
  article: 'Reading',
};
const KEEP: Record<InsideKind, string> = {
  video: 'Keep watching',
  audio: 'Keep listening',
  article: 'Keep reading',
};
const nn = (k: number, one: string, many = `${one}s`) =>
  `${k} ${k === 1 ? one : many}`;

/** A stage's short name: its own, or "Stage III" for one with none. */
export const stageName = (s: InsideStage): string =>
  s.named ? s.name : `Stage ${s.num}`;
/** A stage in full: "Stage I, Arriving", or "Stage III". */
export const stageFull = (s: InsideStage): string =>
  s.named ? `Stage ${s.num}, ${s.name}` : `Stage ${s.num}`;

/** H `hours`: "35 min", "1 h", "2 h 18 min". */
export function hours(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}

/**
 * How far, in two parts, each kept whole (H `progressWords`; pace left out,
 * never a streak): "2 of 11 practices", "about 2 h 18 min to go". The second
 * is null with every stage walked or when a length is unknown.
 */
export function progressParts(
  path: Pick<InsidePath, 'finished' | 'done' | 'total' | 'minLeft'>
): [string, string | null] {
  if (path.finished) return [`All ${nn(path.total, 'practice')} walked`, null];
  const base = `${path.done} of ${nn(path.total, 'practice')}`;
  return [
    base,
    path.minLeft != null && path.minLeft > 0
      ? `about ${hours(path.minLeft)} to go`
      : null,
  ];
}

/** "Recording · 12 min". */
export function kindLen(x: InsidePractice): string {
  return [KIND[x.kind], x.minutes ? `${x.minutes} min` : null]
    .filter(Boolean)
    .join(' · ');
}

/** What is left of a practice you are partway through: "7 min left", or null. */
export function minutesLeft(
  x: InsidePractice,
  part: Part | null
): string | null {
  if (!part || part.n !== x.n || !x.minutes) return null;
  return `${Math.max(1, Math.round(x.minutes * (1 - part.pct / 100)))} min left`;
}

/** A row's state in the side: done, partway, next or later (H `row`). */
export function rowState(
  x: InsidePractice,
  part: Part | null
): 'done' | 'part' | 'next' | 'later' {
  if (x.state === 'done') return 'done';
  if (part && part.n === x.n) return 'part';
  return x.state === 'next' ? 'next' : 'later';
}

/** A row's tag: "Done", "7 min left" (or "Partway"), "Next", or nothing. */
export function rowTag(x: InsidePractice, part: Part | null): string {
  const s = rowState(x, part);
  if (s === 'done') return 'Done';
  if (s === 'part') return minutesLeft(x, part) ?? 'Partway';
  return s === 'next' ? 'Next' : '';
}

/** A stage's count in the side: "Walked", or "2 of 3". */
export const sideCount = (s: InsideStage): string =>
  s.state === 'done' ? 'Walked' : `${s.done} of ${s.total}`;

/** A stage's count on the home's map: "Walked · 3 practices", "0 of 3 practices · 35 min". */
export function mapCount(s: InsideStage): string {
  if (s.state === 'done') return `Walked · ${nn(s.total, 'practice')}`;
  return `${s.done} of ${nn(s.total, 'practice')}${s.minutes ? ` · ${hours(s.minutes)}` : ''}`;
}

/** Why this one is next, in a sentence (H `why`). */
export function whyOf(path: InsidePath, x: InsidePractice): string {
  const s = path.stages[x.stage];
  const at = s.practices.indexOf(x);
  if (x.n === 0) return 'It is where the path begins.';
  if (at === 0)
    return `${stageName(path.stages[x.stage - 1])} is walked, and ${stageName(s)} begins with it.`;
  if (at === s.practices.length - 1)
    return `It is the last practice of ${stageName(s)}.`;
  return `It comes after ${path.list[x.n - 1].title}.`;
}

/** What comes after it, and at a stage's end that the next stage begins (H `thenOf`). */
export function thenOf(path: InsidePath, x: InsidePractice): string {
  const z = path.list[x.n + 1];
  if (!z) return 'Then the end of the path.';
  return z.stage !== x.stage
    ? `Then ${stageFull(path.stages[z.stage])} begins, with ${z.title}.`
    : `Then ${z.title}.`;
}

/** The next button's words: "Next: Tuning fork", "Go on to Listening", or none at the end. */
export function nextWord(path: InsidePath, x: InsidePractice): string | null {
  const z = path.list[x.n + 1];
  if (!z) return null;
  return z.stage !== x.stage
    ? `Go on to ${stageName(path.stages[z.stage])}`
    : `Next: ${z.title}`;
}

/**
 * The done line's words, after Mark as done or a film played to its end (H
 * `saidHtml`, `tailOf`): what is done, and a stage or the whole path walked.
 */
export function doneLine(path: InsidePath, x: InsidePractice): string {
  const s = path.stages[x.stage];
  const lastOfStage = s.practices[s.practices.length - 1] === x;
  const tail = path.finished
    ? ' That is the whole path walked.'
    : lastOfStage && s.state === 'done'
      ? ` ${stageName(s)} is walked.`
      : '';
  return `Done: ${x.title}.${tail}`;
}

/**
 * The home's way in (H `homeHtml`): Start here (just bought), Continue or
 * Welcome back (partway), your next practice, or walk it again.
 */
export function homeWay(
  path: InsidePath,
  part: Part | null,
  back: boolean
): { over: string; cta: string; to: number } {
  if (path.finished || !path.next)
    return { over: 'Every stage walked', cta: 'Walk it again', to: 0 };
  const x = part ? path.list[part.n] : path.next;
  if (path.done === 0 && !part)
    return {
      over: 'Start here',
      cta: x.kind === 'article' ? 'Start reading' : 'Begin',
      to: x.n,
    };
  if (part)
    return {
      over: back ? 'Welcome back' : 'Continue where you left off',
      cta: KEEP[x.kind],
      to: x.n,
    };
  return {
    over: back ? 'Welcome back' : 'Your next practice',
    cta: x.kind === 'article' ? 'Read it' : 'Play next',
    to: x.n,
  };
}

/** Each numeral's width in its own em, in a serif (H `GLYPH`): I is narrow, V and X wide. */
const GLYPH: Record<string, number> = {
  I: 0.36,
  V: 0.74,
  X: 0.74,
  L: 0.64,
  C: 0.72,
  D: 0.78,
  M: 0.92,
};

/**
 * The numerals' column, as wide as this portal's widest numeral (H `numW`),
 * so III, VIII and XIII never run into the stage's name: "1.16em".
 */
export function numeralWidth(
  stages: readonly Pick<InsideStage, 'num'>[]
): string {
  const widest = Math.max(
    0,
    ...stages.map((s) => [...s.num].reduce((w, c) => w + (GLYPH[c] ?? 0.62), 0))
  );
  return `${(widest + 0.08).toFixed(2)}em`;
}

const DAY_MS = 86_400_000;

/**
 * Days away from this portal (H `backOf`: Welcome back at two days or more),
 * from the portal's last activity (Codex-zuied writes it on every play and
 * every practice done). Null under two days, or with no activity yet.
 */
export function daysAway(
  lastActivityAt: string | null,
  now: Date
): number | null {
  if (!lastActivityAt) return null;
  const at = Date.parse(lastActivityAt);
  if (!Number.isFinite(at)) return null;
  const days = Math.floor((now.getTime() - at) / DAY_MS);
  return days >= 2 ? days : null;
}
