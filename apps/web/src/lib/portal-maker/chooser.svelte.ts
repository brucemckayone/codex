/**
 * What the chooser found: the space's pieces, 24 at a time, by name, by kind,
 * or only those in no portal yet.
 *
 * A READ THAT FAILED IS NOT AN EMPTY ONE, and one that comes back late is of
 * something nobody asks for any more. While the next answer is on its way the
 * last one stays, so the list doesn't blink at every letter.
 */
import type { PortalPiece } from '@codex/shared-types';
import {
  boundSearchParam,
  gateSearchQuery,
  isSearchQueryBelowFloor,
} from '@codex/validation/pure';
import type { PieceQuery, PieceServer } from './pieces.svelte';

type Kind = PieceQuery['kind'];
/** From the last letter to the question. */
const PAUSE_MS = 250;

export type Chooser = ReturnType<typeof createChooser>;

export function createChooser(find: PieceServer['findPieces']) {
  let words = $state('');
  let kind = $state<Kind>(null);
  let unused = $state(false);
  let found = $state.raw<readonly PortalPiece[]>([]);
  let total = $state(0);
  let step = $state<'reading' | 'ready' | 'failed'>('reading');
  let page = 0;
  let turn = 0;
  let pause: ReturnType<typeof setTimeout> | undefined;

  async function ask(next: number): Promise<void> {
    clearTimeout(pause);
    turn += 1;
    const mine = turn;
    step = 'reading';
    const answer = await find({
      q: gateSearchQuery(boundSearchParam(words)) ?? '',
      kind,
      unused,
      page: next,
    }).catch(() => ({ ok: false as const }));
    if (mine !== turn) return;
    if (answer.ok === false) {
      step = 'failed';
      return;
    }
    // One that was added meanwhile moves the rest along: none is shown twice.
    const had = next === 1 ? [] : found;
    const ids = new Set(had.map(({ id }) => id));
    found = [...had, ...answer.pieces.filter(({ id }) => !ids.has(id))];
    total = answer.total;
    page = next;
    step = 'ready';
  }

  return {
    get words() {
      return words;
    },
    get kind() {
      return kind;
    },
    get unused() {
      return unused;
    },
    get found() {
      return found;
    },
    get total() {
      return total;
    },
    get step() {
      return step;
    },
    /** How many more a press on "Show more" brings. */
    get more() {
      return Math.min(24, Math.max(0, total - found.length));
    },
    /** Something narrows what is asked for. */
    get narrowed() {
      return !!(gateSearchQuery(words) || kind || unused);
    },
    start: () => ask(1),
    showMore: () => ask(page + 1),
    /** After a failure: the same question. */
    again: () => ask(page + 1),
    find(next: string): void {
      words = next;
      clearTimeout(pause);
      // Too little to ask with: what is shown stays.
      if (isSearchQueryBelowFloor(next)) return;
      pause = setTimeout(() => {
        page = 0;
        void ask(1);
      }, PAUSE_MS);
    },
    pickKind(next: Kind): void {
      kind = kind === next ? null : next;
      page = 0;
      void ask(1);
    },
    onlyUnused(on: boolean): void {
      unused = on;
      page = 0;
      void ask(1);
    },
    stop(): void {
      turn += 1;
      clearTimeout(pause);
    },
  };
}
