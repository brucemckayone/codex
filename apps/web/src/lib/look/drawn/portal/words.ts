/**
 * What the drawn inside of a portal works out from its path (`$lib/portals/
 * inside/model`) and what it says about it. Pure.
 */
import type {
  InsidePath,
  InsidePractice,
  Part,
} from '$lib/portals/inside/model';
import { formatDurationHuman } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import type { RingStage } from '../draw/rings';
import { whatIs } from '../say';

/** A stage as its ring, with which of its practices are done. */
export type PathRing = RingStage & {
  practices: readonly { done: boolean }[];
};

export const ringsOf = (path: InsidePath): PathRing[] =>
  path.stages.map((stage) => ({
    name: stage.name,
    total: stage.total,
    done: stage.done,
    practices: stage.practices.map((x) => ({ done: x.state === 'done' })),
  }));

export const doneIn = (stages: readonly RingStage[]): number =>
  stages.reduce((sum, stage) => sum + stage.done, 0);

/** "Film, 20 min", and what is left of the one they are part way through. */
export function kindWords(x: InsidePractice, part: Part | null): string {
  const what = whatIs(x.kind, x.seconds);
  if (part?.n !== x.n || !x.seconds) return what;
  // Under a minute is still "1 min left": it has not ended.
  const left = Math.max(60, x.seconds * (1 - part.pct / 100));
  return m.drawn_inside_kind_left({
    what,
    left: m.library_time_remaining({ time: formatDurationHuman(left) }),
  });
}

/** Where to go after practice `n`: the next that is not done, from here on first, then from the start. */
export const onwardFrom = (
  path: InsidePath,
  n: number
): InsidePractice | null =>
  path.list.find((x) => x.n > n && x.state !== 'done') ??
  path.list.find((x) => x.n !== n && x.state !== 'done') ??
  null;

/** What marking practice `n` done has finished: its stage, the whole portal, or neither. */
export function finishedBy(
  was: InsidePath,
  now: InsidePath,
  n: number
): 'stage' | 'whole' | null {
  if (now.finished && !was.finished) return 'whole';
  const at = now.list[n]?.stage;
  if (at === undefined) return null;
  const before = was.stages[at];
  const after = now.stages[at];
  return before &&
    after &&
    before.done < after.done &&
    after.done === after.total
    ? 'stage'
    : null;
}
