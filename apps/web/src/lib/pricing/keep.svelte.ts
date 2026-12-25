/**
 * Keep current plan (Codex-2hxff.16, data design §4), for either look: a move
 * to a cheaper plan waits for the renewal, and this calls it off. One call,
 * nothing charged, no confirmation: undoing is free, and the member can pick
 * again at once.
 */
import { invalidateAll } from '$app/navigation';
import { logger } from '$lib/observability';
import { keepCurrentPlan } from '$lib/remote/subscription.remote';
import type { PendingTierChange } from '$lib/types';
import { formatSentenceDate } from '$lib/utils/format';
import { waitingMoveKeepFailedLine } from '$lib/utils/plan-label';
import { scheduledElsewhereLine } from '$lib/utils/scheduled-elsewhere';
import * as m from '$paraglide/messages';
import { failureOf } from './refusal';
import type { Standing } from './standing.svelte';
import { tellTheRest } from './tell-the-rest';

/**
 * What one press of Keep came to. `kept` carries the line it shows; `move`
 * is what waited, whose kind words the line (Codex-2hxff.97).
 */
export type KeepOutcome =
  | {
      kind: 'kept';
      move: PendingTierChange | null;
      plan: string;
      date: string | null;
      amountCents: number | null;
    }
  | { kind: 'failed' }
  | { kind: 'refused'; message: string }
  | { kind: 'landed'; move: PendingTierChange | null }
  | { kind: 'unconfirmed'; reload: boolean };

export type Keep = ReturnType<typeof createKeep>;

export function createKeep(standing: Standing, orgId: () => string) {
  let busy = $state(false);
  /** The line under the notice. Never stored: gone on the next visit. */
  let outcome = $state<KeepOutcome | null>(null);
  /** The move a failed Keep left in place, for its "still set" line. */
  let failedMove = $state<PendingTierChange | null>(null);

  /** Put the plan back. Says what it came to; the caller decides where to show it. */
  async function run(): Promise<KeepOutcome> {
    const move = standing.pendingMove;
    try {
      const result = await keepCurrentPlan({ organizationId: orgId() });
      if (!result.success) {
        const failure = failureOf(result);
        // The renewal it waited for has happened: the member is on the
        // cheaper plan now, so the page reads it again (data design §4).
        // A failure with no API answer may have kept it: read it again too.
        if (
          failure.detailsCode === 'MOVE_ALREADY_LANDED' ||
          failure.code === undefined
        ) {
          return await reread(
            failure.detailsCode === 'MOVE_ALREADY_LANDED'
              ? 'landed'
              : 'unconfirmed',
            move
          );
        }
        // A Stripe schedule that isn't ours: a retry can't help.
        const elsewhere = scheduledElsewhereLine(failure);
        if (elsewhere) return { kind: 'refused', message: elsewhere };
        logger.warn('pricing: keep current plan refused', {
          status: failure.status,
          code: failure.detailsCode ?? failure.code,
        });
        return { kind: 'failed' };
      }
      const plan = standing.planName;
      standing.take(result.data);
      await tellTheRest();
      return {
        kind: 'kept',
        move,
        plan,
        date: standing.periodEnd,
        amountCents: result.data?.amountCents ?? null,
      };
    } catch (error) {
      logger.warn('pricing: keep current plan got no answer', {
        error: error instanceof Error ? error.message : String(error),
      });
      return reread('unconfirmed', move);
    }
  }

  /** Read the subscription again after a Keep whose result isn't known here. */
  async function reread(
    kind: 'landed' | 'unconfirmed',
    move: PendingTierChange | null
  ): Promise<KeepOutcome> {
    try {
      await invalidateAll();
    } catch (refreshError) {
      logger.warn('pricing: re-reading the plan after keep failed', {
        error:
          refreshError instanceof Error
            ? refreshError.message
            : String(refreshError),
      });
      return { kind: 'unconfirmed', reload: true };
    }
    return kind === 'landed' ? { kind, move } : { kind, reload: false };
  }

  /** Show what Keep came to under the notice (it takes focus). */
  function show(next: KeepOutcome, move: PendingTierChange | null) {
    failedMove = next.kind === 'failed' ? move : null;
    outcome = next;
  }

  return {
    get busy() {
      return busy;
    },
    get outcome() {
      return outcome;
    },
    get failedMove() {
      return failedMove;
    },
    run,
    show,
    clear() {
      outcome = null;
    },
    /** The notice's own button (waiting-move states 2-4). */
    async fromNotice() {
      if (busy) return;
      const move = standing.pendingMove;
      busy = true;
      outcome = null;
      try {
        show(await run(), move);
      } finally {
        busy = false;
      }
    },
    /** "We couldn't keep Pro just now, so your move to Basic is still set…" */
    failedLine: (move: PendingTierChange | null): string =>
      move
        ? waitingMoveKeepFailedLine(move, standing.planName, formatSentenceDate)
        : m.pricing_refusal_change_refused(),
  };
}
