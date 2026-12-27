/**
 * A plan's move, previewed then confirmed (Codex-4mxee.10.7; home-you U1/U2,
 * kit/you.js `manage`, kit/you2.js `panel`): Your membership's Change plan,
 * and a portal plan's move between monthly and yearly. Both follow the
 * membership's own dialog (the pricing page's, Codex-2hxff.15/.96):
 *
 *   Choose  → the preview is asked for; its line waits in a skeleton.
 *   ready   → the confirm shows the preview's own figures.
 *   Confirm → the change is sent WITH the preview's `prorationDate`, `quote`
 *             and `newRecurringAmountCents`, unchanged (the caller's
 *             `commit` builds that input from the preview it is handed).
 *   Stale   → the server refuses a preview gone stale or a price that moved
 *             (TIER_CHANGE_PREVIEW_EXPIRED): it is previewed again, and the
 *             confirm says the price moved. Nothing was charged.
 *   Refused → the refusal's own words; nothing changes.
 *   No answer → it may have been made, and charged: `unconfirmed` reads the
 *             plan again and says so. No confirm is left to press twice.
 *
 * A late preview of a choice since dropped (Not now, another Choose) is
 * ignored: each ask carries a turn, and only the newest may land. Once it is
 * confirmed it cannot be put away until it is answered (`paying`): the money
 * may be on its way, and the page must show what it bought.
 */

import { wasAnswered } from './unconfirmed';

/** A command's answer, as the subscription remotes return it. */
export type CommandAnswer<T> =
  | { success: true; data: T }
  | {
      success: false;
      code?: string | undefined;
      detailsCode?: string | undefined;
      message?: string;
      status?: number;
    };

/** Why a move was refused, by what the page says about it. */
export type MoveRefusal =
  | 'not-sold'
  | 'due'
  | 'declined'
  | 'cancelling'
  | 'refused';

export const PREVIEW_EXPIRED = 'TIER_CHANGE_PREVIEW_EXPIRED';

/**
 * A command's answer; a throw (the network) is a failure with no code, as one
 * the server could not read an answer for. The page compares `success === true`: the web app is not under strictNullChecks,
 * where a truthy test on the flag does not narrow the answer.
 */
async function answerOf<T>(
  send: () => Promise<CommandAnswer<T>>
): Promise<CommandAnswer<T>> {
  try {
    return await send();
  } catch {
    return { success: false };
  }
}

/** A refusal's kind, from the worker's code or its details' code. */
export function refusalOf(answer: {
  code?: string | undefined;
  detailsCode?: string | undefined;
}): MoveRefusal | 'stale' {
  const codes = [answer.code, answer.detailsCode];
  if (codes.includes(PREVIEW_EXPIRED)) return 'stale';
  if (codes.includes('PAYMENT_REQUIRED')) return 'declined';
  if (codes.includes('COURSE_PLAN_BILLING_NOT_SOLD')) return 'not-sold';
  if (codes.includes('COURSE_PLAN_PAYMENT_DUE')) return 'due';
  if (codes.includes('TIER_CHANGE_CANCELLING')) return 'cancelling';
  return 'refused';
}

export interface PlanChangeDeps<Target, Preview, Result> {
  preview: (target: Target) => Promise<CommandAnswer<Preview>>;
  /** Sends the change, built from `preview` passed back unchanged. */
  commit: (target: Target, preview: Preview) => Promise<CommandAnswer<Result>>;
  /** The change was made: the page takes the answer. */
  done: (result: Result, target: Target, preview: Preview) => void;
  /** Nobody answered, so it may have been made: the page reads again, and says so. */
  unconfirmed: (target: Target, preview: Preview) => Promise<void>;
}

export type ChangePhase = 'idle' | 'previewing' | 'ready' | 'paying' | 'failed';

export class PlanChange<Target extends { id: string }, Preview, Result> {
  chosen = $state<Target | null>(null);
  preview = $state<Preview | null>(null);
  phase = $state<ChangePhase>('idle');
  /** The price moved since the confirm first showed: say so. */
  moved = $state(false);
  /** The preview could not be read: no confirm is offered, Try again asks again. */
  previewFailed = $state(false);
  refusal = $state<MoveRefusal | null>(null);

  #turn = 0;
  readonly #deps: PlanChangeDeps<Target, Preview, Result>;

  constructor(deps: PlanChangeDeps<Target, Preview, Result>) {
    this.#deps = deps;
  }

  /** Confirmed, and not answered yet: every other press waits for that. */
  get paying(): boolean {
    return this.phase === 'paying';
  }

  /** Choose a plan (again: put it away). */
  async choose(target: Target): Promise<void> {
    if (this.paying) return;
    if (this.chosen?.id === target.id && this.phase !== 'failed') {
      this.notNow();
      return;
    }
    this.chosen = target;
    this.moved = false;
    await this.#ask(target);
  }

  /** Ask for the preview again (Try again). */
  async retry(): Promise<void> {
    if (this.chosen && !this.paying) await this.#ask(this.chosen);
  }

  notNow(): void {
    if (!this.paying) this.#clear();
  }

  #clear(): void {
    this.#turn += 1;
    this.chosen = null;
    this.preview = null;
    this.phase = 'idle';
    this.moved = false;
    this.previewFailed = false;
    this.refusal = null;
  }

  async confirm(): Promise<void> {
    const target = this.chosen;
    const preview = this.preview;
    if (!target || !preview || this.phase !== 'ready') return;
    this.phase = 'paying';
    this.refusal = null;
    const answer = await answerOf(() => this.#deps.commit(target, preview));
    if (answer.success === true) {
      this.#clear();
      this.#deps.done(answer.data, target, preview);
      return;
    }
    if (!wasAnswered(answer)) {
      await this.#deps.unconfirmed(target, preview);
      this.#clear();
      return;
    }
    const why = refusalOf(answer);
    if (why === 'stale') {
      // Nothing was charged: show the price as it is now, and ask again.
      await this.#ask(target);
      if (this.chosen?.id === target.id) this.moved = true;
      return;
    }
    this.phase = 'failed';
    this.refusal = why;
  }

  async #ask(target: Target): Promise<void> {
    const turn = ++this.#turn;
    this.phase = 'previewing';
    this.preview = null;
    this.previewFailed = false;
    this.refusal = null;
    const answer = await answerOf(() => this.#deps.preview(target));
    if (turn !== this.#turn) return;
    if (answer.success === true) {
      this.preview = answer.data;
      this.phase = 'ready';
      return;
    }
    const why = refusalOf(answer);
    this.phase = 'failed';
    if (why === 'refused' || why === 'stale') {
      this.previewFailed = true;
    } else {
      this.refusal = why;
    }
  }
}
