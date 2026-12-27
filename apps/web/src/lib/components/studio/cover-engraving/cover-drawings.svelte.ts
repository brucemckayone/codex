/**
 * Every cover being drawn in this tab, one at a time.
 *
 * The builder's cover panel and the portals list both ask here, so a drawing
 * goes on while the creator moves between them, and two are never made or
 * sent side by side: the server takes 20 a minute, and a phone has room for
 * one.
 *
 * A portal is asked for by its id alone. Its cover is read afresh each time
 * and the drawings are sent with that cover's key, so they can never stand
 * over a picture they were not made from.
 */
import type { CoverEngraving } from '@codex/shared-types';
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { logger } from '$lib/observability';
import { drawCover } from '$lib/portals/engraving/draw-cover';
import { INKS_NAME, isDrawn } from '$lib/portals/engraving/inks';
import {
  getJourneySellMedia,
  uploadCoverEngraving,
} from '$lib/remote/journeys.remote';
import { readFreshQuery } from '$lib/remote/query-result';
import { getThumbnailUrl } from '$lib/utils/image';

/**
 * Why a cover isn't drawn. `unreadable` and `undrawn` are the browser's;
 * `refused` is the server's, in its own words; `busy` is the server still
 * asking us to wait after a minute of it; `unsent` is no answer at all.
 */
export type DrawingFailure =
  | { why: 'unreadable' | 'undrawn' | 'busy' | 'unsent' }
  | { why: 'refused'; message: string };

/** `coverEngraving` is null when the portal has no cover to draw. */
export type DrawingOutcome =
  | { ok: true; coverEngraving: CoverEngraving | null }
  | { ok: false; failure: DrawingFailure };

/** Where a portal's drawing is: in line, being made, or being kept. */
export type DrawingStep = 'waiting' | 'drawing' | 'keeping';

interface Job {
  outcome: Promise<DrawingOutcome>;
  /** Asked for again since its cover was read: look once more at the end. */
  again: boolean;
}

/** One press of "draw them": how far it is, and what could not be drawn. */
export interface DrawingRun {
  readonly total: number;
  readonly done: number;
  /** The portal being drawn, by its title; null once the run is over. */
  readonly now: string | null;
  readonly failed: readonly {
    id: string;
    title: string;
    failure: DrawingFailure;
  }[];
}

/** The server counts a minute at a time, so this waits a little over one. */
const BUSY_PAUSE_MS = 16_000;
const BUSY_TURNS = 5;

/** How many covers one ask follows, when the cover keeps being changed. */
const COVER_TURNS = 3;

const failed = (failure: DrawingFailure): DrawingOutcome => ({
  ok: false,
  failure,
});

class CoverDrawings {
  readonly #steps = new SvelteMap<string, DrawingStep>();
  readonly #failures = new SvelteMap<string, DrawingFailure>();
  readonly #settled = new SvelteSet<string>();
  readonly #jobs = new Map<string, Job>();
  #line: Promise<unknown> = Promise.resolve();
  #run = $state.raw<DrawingRun | null>(null);
  #stopping = $state(false);

  /** Where this portal's drawing is, or null when none is being made. */
  step(pageId: string): DrawingStep | null {
    return this.#steps.get(pageId) ?? null;
  }

  /** Why the last try failed, until it is tried again. */
  failure(pageId: string): DrawingFailure | null {
    return this.#failures.get(pageId) ?? null;
  }

  /**
   * Whether this portal was seen to in this tab, so nothing is left to draw:
   * a list read before that still says there is.
   */
  settled(pageId: string): boolean {
    return this.#settled.has(pageId);
  }

  /** The last run over several covers, going or finished. */
  get run(): DrawingRun | null {
    return this.#run;
  }

  /** Whether several covers are being drawn. */
  get running(): boolean {
    return this.#run?.now != null;
  }

  /** Whether it was told to stop, and is finishing the cover it is on. */
  get stopping(): boolean {
    return this.#stopping;
  }

  /** Forget why it failed: its cover was changed or removed. */
  forget(pageId: string): void {
    this.#failures.delete(pageId);
  }

  /**
   * Draw this portal's cover and keep both drawings. Does nothing when they
   * are there already. Never rejects.
   */
  draw(pageId: string): Promise<DrawingOutcome> {
    const known = this.#jobs.get(pageId);
    if (known) {
      known.again = true;
      return known.outcome;
    }
    this.#failures.delete(pageId);
    this.#settled.delete(pageId);
    this.#steps.set(pageId, 'waiting');
    const outcome = this.#line.then(() => this.#work(pageId));
    this.#line = outcome;
    this.#jobs.set(pageId, { outcome, again: false });
    return outcome;
  }

  /**
   * Draw each portal's cover in turn. It ends early when the creator stops it,
   * and when the server can't be reached: the rest would only fail the same
   * way.
   */
  async drawAll(
    portals: readonly { readonly id: string; readonly title: string }[]
  ): Promise<void> {
    if (this.running || portals.length === 0) return;
    let run: DrawingRun = {
      total: portals.length,
      done: 0,
      now: null,
      failed: [],
    };
    this.#stopping = false;
    for (const { id, title } of portals) {
      if (this.#stopping) break;
      this.#run = { ...run, now: title };
      const outcome = await this.draw(id);
      if (outcome.ok === false) {
        const { failure } = outcome;
        run = { ...run, failed: [...run.failed, { id, title, failure }] };
        if (failure.why === 'unsent' || failure.why === 'busy') break;
      } else {
        run = { ...run, done: run.done + 1 };
      }
    }
    this.#run = run;
    this.#stopping = false;
  }

  /** Finish the cover being drawn, then draw no more. */
  stop(): void {
    if (this.running) this.#stopping = true;
  }

  /** Put a finished run's outcome away: the list that showed it is gone. */
  clearRun(): void {
    if (!this.running) this.#run = null;
  }

  async #work(pageId: string): Promise<DrawingOutcome> {
    const job = this.#jobs.get(pageId);
    let outcome: DrawingOutcome;
    try {
      do {
        if (job) job.again = false;
        outcome = await this.#drawOnce(pageId);
      } while (job?.again);
    } catch (error) {
      logger.warn('cover_drawing.unsent', { pageId, error: String(error) });
      outcome = failed({ why: 'unsent' });
    }
    this.#jobs.delete(pageId);
    this.#steps.delete(pageId);
    if (outcome.ok === false) this.#failures.set(pageId, outcome.failure);
    else this.#settled.add(pageId);
    return outcome;
  }

  async #drawOnce(pageId: string): Promise<DrawingOutcome> {
    for (let turn = 0; turn < COVER_TURNS; turn += 1) {
      this.#steps.set(pageId, 'drawing');
      const media = await readFreshQuery(getJourneySellMedia({ pageId }));
      if (!media?.coverKey || !media.coverImageUrl) {
        return { ok: true, coverEngraving: null };
      }
      if (media.coverEngraving && isDrawn(media.coverEngraving)) {
        return { ok: true, coverEngraving: media.coverEngraving };
      }
      const drawn = await drawCover(getThumbnailUrl(media.coverImageUrl, 'xl'));
      if (drawn.ok === false) return failed({ why: drawn.why });

      this.#steps.set(pageId, 'keeping');
      const kept = await this.#keep({
        pageId,
        coverKey: media.coverKey,
        inks: INKS_NAME,
        ...drawn.drawings,
      });
      if (kept.ok !== false) return kept;
      if (kept.why === 'busy') return failed({ why: 'busy' });
      if (kept.why === 'refused') {
        return failed({ why: 'refused', message: kept.message });
      }
      // `changed`: the cover is another one by now, so draw that.
    }
    return failed({ why: 'undrawn' });
  }

  /** Send a pair, and the same pair again each time the server says wait. */
  async #keep(pair: Parameters<typeof uploadCoverEngraving>[0]) {
    let answer = await uploadCoverEngraving(pair);
    for (
      let turn = 1;
      turn < BUSY_TURNS && answer.ok === false && answer.why === 'busy';
      turn += 1
    ) {
      await new Promise((resolve) => setTimeout(resolve, BUSY_PAUSE_MS));
      answer = await uploadCoverEngraving(pair);
    }
    return answer;
  }
}

export const coverDrawings = new CoverDrawings();
