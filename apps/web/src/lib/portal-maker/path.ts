/**
 * What can be done to a portal's path. Every one of these is made on a
 * document and nothing else, so dragging, the arrow keys and a menu cannot
 * come to different answers: each of them ends here.
 *
 * A PIECE SITS IN ONE STAGE. Putting it somewhere takes it from wherever else
 * it was. A portal that came across with one twice keeps it so until it is
 * moved, which is why a practice is always named with its stage.
 *
 * A GAP is a place between: 0 is before the first, and as many as there are is
 * after the last. It is counted before anything has moved.
 */
import type {
  PortalDoc,
  PortalDocStage,
  PortalPieceNamed,
} from '@codex/shared-types';
import { MOST } from './limits';

type Path = Pick<PortalDoc, 'stages'>;
type Practice = PortalDocStage['practices'][number];

/** One practice, where it stands. */
export interface Spot {
  stage: string;
  content: string;
}

export const stageAt = (path: Path, id: string): number =>
  path.stages.findIndex((stage) => stage.id === id);

const stageOf = (path: Path, id: string) => path.stages[stageAt(path, id)];

const placeIn = (stage: PortalDocStage | undefined, content: string): number =>
  stage?.practices.findIndex((p) => p.content === content) ?? -1;

/** The stage that has it, the first where there are two. */
export const stageWith = (
  path: Path,
  content: string
): PortalDocStage | undefined =>
  path.stages.find((stage) => placeIn(stage, content) >= 0);

// ── Stages ───────────────────────────────────────────────────────────────────

export const freshStage = (name = ''): PortalDocStage => ({
  id: crypto.randomUUID(),
  name,
  gloss: '',
  about: '',
  picture: null,
  practices: [],
});

/**
 * The names in a list from somewhere else, one a line, without the numbers or
 * the dots it had there.
 */
export const namesIn = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);

/**
 * New stages, after the one named or at the end. Only as many as there is room
 * for: a path longer than the server takes could never be saved again.
 */
export function addStages(
  path: Path,
  stages: readonly PortalDocStage[],
  after?: string
): string[] {
  const room = Math.max(0, MOST.stages - path.stages.length);
  const fit = stages.slice(0, room);
  const at = after === undefined ? -1 : stageAt(path, after);
  path.stages.splice(at < 0 ? path.stages.length : at + 1, 0, ...fit);
  return fit.map(({ id }) => id);
}

/** Put a stage in a gap. Where it is now, or -1 when it stayed where it was. */
export function moveStage(path: Path, id: string, gap: number): number {
  const from = stageAt(path, id);
  if (from < 0) return -1;
  const to = gap > from ? gap - 1 : gap;
  if (to === from || to < 0 || to >= path.stages.length) return -1;
  const [stage] = path.stages.splice(from, 1);
  if (stage) path.stages.splice(to, 0, stage);
  return to;
}

export interface TakenStage {
  stage: PortalDocStage;
  at: number;
}

export function takeStageOut(path: Path, id: string): TakenStage | null {
  const at = stageAt(path, id);
  if (at < 0) return null;
  const [stage] = path.stages.splice(at, 1);
  return stage ? { stage, at } : null;
}

/**
 * Back where it was. What was put into another stage since stays there, and a
 * stage that is back already (an undo in the bar) is not put in twice.
 */
export function putStageBack(path: Path, { stage, at }: TakenStage): void {
  if (stageAt(path, stage.id) >= 0) return;
  if (path.stages.length >= MOST.stages) return;
  path.stages.splice(at, 0, {
    ...stage,
    practices: stage.practices.filter((p) => !stageWith(path, p.content)),
  });
}

// ── Practices ────────────────────────────────────────────────────────────────

const hasRoom = (stage: PortalDocStage) =>
  stage.practices.length < MOST.practices;

/** Out of every stage it is in, but for one. */
function clearElsewhere(path: Path, content: string, but?: string): void {
  for (const stage of path.stages)
    if (stage.id !== but && placeIn(stage, content) >= 0)
      stage.practices = stage.practices.filter((p) => p.content !== content);
}

/** A practice, into a gap of a stage. False when nothing changed. */
export function movePiece(
  path: Path,
  from: Spot,
  to: { stage: string; gap: number }
): boolean {
  const [source, target] = [stageOf(path, from.stage), stageOf(path, to.stage)];
  const at = placeIn(source, from.content);
  const practice = source?.practices[at];
  if (!source || !target || !practice) return false;
  if (source !== target && !hasRoom(target)) return false;
  let gap = Math.min(Math.max(to.gap, 0), target.practices.length);
  const held = placeIn(target, from.content);
  if (source === target && (gap === at || gap === at + 1)) return false;
  // It leaves its own place, and one it may also have had here.
  if (held >= 0 && held < gap) gap -= 1;
  source.practices.splice(at, 1);
  clearElsewhere(path, from.content);
  target.practices.splice(gap, 0, practice);
  return true;
}

/**
 * One place up or down. From the end of a stage it goes on into the next one,
 * so the keys alone can carry a practice anywhere on the path.
 */
export function stepPiece(path: Path, spot: Spot, by: -1 | 1): Spot | null {
  const i = stageAt(path, spot.stage);
  const stage = path.stages[i];
  const at = placeIn(stage, spot.content);
  if (!stage || at < 0) return null;
  const to = at + by;
  if (to >= 0 && to < stage.practices.length) {
    movePiece(path, spot, { stage: stage.id, gap: by < 0 ? to : to + 1 });
    return spot;
  }
  const next = path.stages[i + by];
  if (!next) return null;
  const gap = by < 0 ? next.practices.length : 0;
  if (!movePiece(path, spot, { stage: next.id, gap })) return null;
  return { stage: next.id, content: spot.content };
}

/** Choose a piece for a stage: it goes last. False when it can't. */
export function placePiece(
  path: Path,
  content: string,
  stage: string
): boolean {
  const target = stageOf(path, stage);
  if (!target || placeIn(target, content) >= 0) return false;
  const holder = stageWith(path, content);
  if (holder)
    return movePiece(
      path,
      { stage: holder.id, content },
      { stage, gap: target.practices.length }
    );
  if (!hasRoom(target)) return false;
  target.practices.push({ content, tryIt: false });
  return true;
}

export interface TakenPiece extends Spot {
  practice: Practice;
  at: number;
}

export function takePieceOut(path: Path, spot: Spot): TakenPiece | null {
  const stage = stageOf(path, spot.stage);
  const at = placeIn(stage, spot.content);
  if (!stage || at < 0) return null;
  const [practice] = stage.practices.splice(at, 1);
  return practice ? { ...spot, practice, at } : null;
}

/** Back where it was, unless it was put somewhere since, or its stage is gone. */
export function putPieceBack(path: Path, taken: TakenPiece): boolean {
  const stage = stageOf(path, taken.stage);
  if (!stage || !hasRoom(stage) || stageWith(path, taken.content)) return false;
  stage.practices.splice(taken.at, 0, taken.practice);
  return true;
}

/**
 * Another piece in the same place. Whether people may try it was said of the
 * one that was there, so it is not said of this one.
 */
export function swapPiece(path: Path, spot: Spot, next: string): boolean {
  if (next === spot.content) return false;
  const stage = stageOf(path, spot.stage);
  if (!stage || placeIn(stage, spot.content) < 0) return false;
  clearElsewhere(path, next);
  const at = placeIn(stage, spot.content);
  stage.practices.splice(at, 1, { content: next, tryIt: false });
  return true;
}

export function letTry(path: Path, spot: Spot, on: boolean): void {
  const practice = stageOf(path, spot.stage)?.practices.find(
    (p) => p.content === spot.content
  );
  if (practice) practice.tryIt = on;
}

// ── How long it is ───────────────────────────────────────────────────────────

type Known = Readonly<
  Record<string, Pick<PortalPieceNamed, 'minutes'> | undefined>
>;

/** Of the lengths that are known. */
export const minutesIn = (stage: PortalDocStage, pieces: Known): number =>
  stage.practices.reduce(
    (sum, { content }) => sum + (pieces[content]?.minutes ?? 0),
    0
  );

/** How wide a piece is drawn when its length isn't known. */
const UNKNOWN = 5;
/** A stage alone on its path must not look long for it. */
const SHORTEST = 20;

/** A stage drawn to scale: its share of the longest, and each practice's part. */
export function drawnTo(
  stage: PortalDocStage,
  pieces: Known,
  longest: number
): { share: number; parts: number[] } {
  const parts = stage.practices.map(
    ({ content }) => pieces[content]?.minutes || UNKNOWN
  );
  const long = parts.reduce((sum, part) => sum + part, 0);
  return { share: Math.min(1, long / Math.max(SHORTEST, longest)), parts };
}

export const longestStage = (path: Path, pieces: Known): number =>
  Math.max(
    0,
    ...path.stages.map((stage) =>
      drawnTo(stage, pieces, 1).parts.reduce((sum, part) => sum + part, 0)
    )
  );
