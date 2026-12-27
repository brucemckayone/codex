/**
 * Changing the plan somebody holds, on the pricing page, for either look: the
 * dialog's whole course, without its markup.
 *
 * Preview first: it opens on a fresh proration preview from Stripe, shows the
 * exact charge or credit, then commits with what that preview said, so the
 * member pays what they confirmed. A move to a cheaper plan waits for the
 * renewal instead (Codex-2hxff.16): nothing is charged. Some choices ask a
 * question before any preview (`step`).
 *
 * The words it is drawn with are `change-words`.
 */
import { invalidateAll } from '$app/navigation';
import { membershipChangeInput } from '$lib/membership/course-plans';
import { logger } from '$lib/observability';
import {
  changeSubscriptionTier,
  previewSubscriptionTierChange,
} from '$lib/remote/subscription.remote';
import type {
  PendingTierChange,
  SubscriptionTier,
  TierChangePreview,
} from '$lib/types';
import * as m from '$paraglide/messages';
import type { Keep, KeepOutcome } from './keep.svelte';
import type { BillingInterval } from './offer';
import { describeRefusal, failureOf } from './refusal';
import type { Standing } from './standing.svelte';
import { tellTheRest } from './tell-the-rest';

/**
 * A dialog that asks something before any preview (Codex-2hxff.16):
 * - `keep_first`: a dearer plan while a move waits. Continue keeps the
 *   current plan, then shows the usual upgrade preview (T2, page 1
 *   states 6-8): the item carries the cheaper Price until then, so a
 *   preview would credit the wrong amount.
 * - `interval_while_moving`: a billing switch while a move waits (Q3).
 * - `two_steps`: a cheaper plan on yearly billing, from monthly (T1, Q1).
 */
export type ChangeStep = 'keep_first' | 'interval_while_moving' | 'two_steps';

type Place = () => HTMLElement | null;

export interface ChangeNeeds {
  standing: Standing;
  keep: Keep;
  org: () => { id: string; name: string };
  /** The billing the page is showing its prices by. */
  interval: () => BillingInterval;
  showBy: (interval: BillingInterval) => void;
  /** Where focus may go as the dialog closes: this look's own places. */
  places: {
    /** The line Keep's outcome is said in. */
    outcome: Place;
    /** The waiting move's own Keep. */
    keep: Place;
    /** Manage plan, on the plan they hold. */
    manage: Place;
  };
}

export type Change = ReturnType<typeof createChange>;

export function createChange(needs: ChangeNeeds) {
  const { standing, keep, places } = needs;

  let open = $state(false);
  let tier = $state<SubscriptionTier | null>(null);
  let preview = $state<TierChangePreview | null>(null);
  let previewLoading = $state(false);
  let previewError = $state('');
  /** A retry of the preview can work; otherwise Close, not Try again. */
  let previewRetryable = $state(true);
  /**
   * Shown above a preview fetched again because the confirmed one had
   * expired (Codex-2hxff.15), or, in the info tone, because step 1 of an
   * upgrade cleared a waiting move (Codex-2hxff.16).
   */
  let notice = $state('');
  let noticeTone = $state<'warning' | 'info'>('warning');
  /** The card it was opened from called it an upgrade: its title meanwhile. */
  let upgrade = $state(false);
  let step = $state<ChangeStep | null>(null);
  let keeping = $state(false);
  let keepError = $state('');
  /** The plan a confirm is out for. */
  let switching = $state<string | null>(null);
  let switchError = $state('');
  /**
   * A retry of the switch can work (Codex-2hxff.69): otherwise the dialog
   * offers Close, not Confirm again.
   */
  let switchRetryable = $state(true);
  /**
   * Step 1 of an upgrade cleared this waiting change: a declined charge in
   * step 2 says so, and nothing puts it back by itself.
   */
  let clearedMove = $state<PendingTierChange | null>(null);

  /**
   * Another cheaper plan while a move waits: it replaces the move (latest
   * wins, T2), so the dialog says "instead of Basic" (page 1 state 5).
   */
  const replacing = $derived(
    standing.pendingMove !== null &&
      tier !== null &&
      standing.pendingMove.tierId !== tier.id
  );
  /** Refused for a reason that won't change: the dialog offers Close only. */
  const refusedForGood = $derived(
    (previewError !== '' && !previewRetryable) ||
      (switchError !== '' && !switchRetryable)
  );

  /** The button that opened the dialog, for `closeFocus`. */
  let opener: HTMLElement | null = null;

  /** Nothing loaded, asked or refused. */
  function empty() {
    preview = null;
    previewLoading = false;
    previewError = '';
    previewRetryable = true;
    switchError = '';
    switchRetryable = true;
    notice = '';
    noticeTone = 'warning';
    step = null;
    keepError = '';
  }

  /** Opened afresh on `on`, with nothing loaded yet. */
  function openOn(on: SubscriptionTier) {
    // A step inside the dialog opens it again: keep the first opener.
    if (!open) {
      opener =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    }
    tier = on;
    open = true;
    empty();
  }

  function close() {
    open = false;
    tier = null;
    empty();
    clearedMove = null;
  }

  /** It was closed, or opened on another plan, while an answer was out. */
  const gone = (asked: SubscriptionTier) => !open || tier?.id !== asked.id;

  /**
   * The step a refusal asks for, when the page can show it: the server
   * enforces the same rules, so a stale page or another client meets them as
   * refusals. Without the move in hand there's nothing to name, so those fall
   * through to a plain refusal and a re-read.
   */
  function stepForRefusal(detailsCode: string | undefined): ChangeStep | null {
    switch (detailsCode) {
      case 'TIER_CHANGE_TWO_STEPS':
        return 'two_steps';
      case 'PENDING_MOVE_KEEP_FIRST':
        return standing.pendingMove ? 'keep_first' : null;
      case 'TIER_CHANGE_INTERVAL_WHILE_MOVING':
        return standing.pendingMove ? 'interval_while_moving' : null;
      default:
        return null;
    }
  }

  /**
   * Open on `to` and fetch a fresh proration preview from Stripe. It stays
   * open while loading; the preview's `prorationDate` is pinned and threaded
   * back into the commit, so Stripe charges exactly the amount displayed.
   * `why` says why the dialog is asking again.
   */
  async function ask(
    to: SubscriptionTier,
    why = '',
    tone: 'warning' | 'info' = 'warning'
  ) {
    openOn(to);
    previewLoading = true;
    notice = why;
    noticeTone = tone;

    try {
      const result = await previewSubscriptionTierChange({
        organizationId: needs.org().id,
        newTierId: to.id,
        billingInterval: needs.interval(),
      });
      // A stale preview, landing after the dialog closed or opened on a
      // different plan, is dropped silently.
      if (gone(to)) return;
      if (!result.success) {
        const failure = failureOf(result);
        const asks = stepForRefusal(failure.detailsCode);
        if (asks) {
          step = asks;
          return;
        }
        const refusal = describeRefusal(failure, 'change', needs.org().name);
        previewError = refusal.message;
        previewRetryable = refusal.retryable;
        if (refusal.refreshPlans) invalidateAll();
        return;
      }
      preview = result.data;
    } catch (error) {
      logger.warn('pricing: a plan-change preview got no answer', {
        error: error instanceof Error ? error.message : String(error),
      });
      if (gone(to)) return;
      // No answer (the network dropped): fixed copy, never the error's own
      // text, and a retry can work: a preview changes nothing.
      previewError = m.subscription_checkout_error();
      previewRetryable = true;
    } finally {
      if (tier?.id === to.id) previewLoading = false;
    }
  }

  /**
   * Another plan's button. While a move waits, a dearer plan asks first
   * (`keep_first`); everything else opens the preview.
   */
  function chooseTier(to: SubscriptionTier, isUpgrade: boolean) {
    keep.clear();
    clearedMove = null;
    upgrade = isUpgrade;
    if (standing.moveShown && isUpgrade) {
      openOn(to);
      step = 'keep_first';
      return;
    }
    ask(to);
  }

  /**
   * The current plan's billing switch. Into yearly it is refused while
   * anything waits (Q3): it starts a new period today. Into monthly it waits
   * for the year's end too, so it joins what waits (Codex-2hxff.97, Q2): the
   * preview says so.
   */
  function chooseInterval(on: SubscriptionTier) {
    keep.clear();
    clearedMove = null;
    upgrade = false;
    if (standing.moveShown && needs.interval() === 'year') {
      openOn(on);
      step = 'interval_while_moving';
      return;
    }
    ask(on);
  }

  /**
   * The dialog's Keep: Continue in `keep_first` goes on to the upgrade
   * preview; Keep Pro in `interval_while_moving` stops there (Q3: "keep Pro
   * first and then switch" is two things the member does).
   */
  async function keepPlan(on: SubscriptionTier) {
    if (keeping) return;
    const asked = step;
    const move = standing.pendingMove;
    keeping = true;
    keepError = '';
    let outcome: KeepOutcome;
    try {
      outcome = await keep.run();
    } finally {
      keeping = false;
    }
    if (gone(on)) return;
    if (outcome.kind === 'failed') {
      keepError = keep.failedLine(move);
      return;
    }
    if (outcome.kind === 'refused') {
      keepError = outcome.message;
      return;
    }
    if (outcome.kind === 'kept' && asked === 'keep_first' && move) {
      const plan = outcome.plan;
      clearedMove = move;
      await ask(
        on,
        move.kind === 'billing'
          ? m.pricing_change_billing_cancelled({ currentPlan: plan })
          : m.pricing_change_move_cancelled({
              movingTo: move.tierName,
              currentPlan: plan,
            }),
        'info'
      );
      return;
    }
    close();
    keep.show(outcome, move);
  }

  /**
   * The first of two steps (T1): the plan first, on the monthly billing the
   * member has now. Two steps are asked only from monthly (contract
   * 90bef17e), so this holds even before the page knows their billing.
   */
  function startFirstStep(to: SubscriptionTier) {
    needs.showBy('month');
    upgrade = false;
    ask(to);
  }

  /** Confirm what the preview showed. */
  async function confirm(to: SubscriptionTier) {
    const shown = preview;
    // Confirm is offered beside a preview only: nothing unseen is ever sent.
    if (switching || !shown) return;

    // A move to a cheaper plan waits for the renewal: the member keeps the
    // plan they have, so nothing on the page flips until the server says.
    const waits = shown.takesEffect === 'period_end';
    // A dearer plan on monthly, from yearly (C(b), Codex-2hxff.97): the plan
    // changes now, on yearly billing, and monthly billing waits for the
    // year's end.
    const billingWaits = shown.billingChange != null;

    switching = to.id;
    switchError = '';
    switchRetryable = true;

    // Optimistic flip — both tier and interval may change in a single swap.
    // A change never touches a pending cancellation: the page refuses one
    // while set to cancel (Q2), and so does the server.
    const putBack = standing.flip({
      tierId: waits ? null : to.id,
      billingInterval: waits || billingWaits ? null : needs.interval(),
      // As the preview they confirm says it. Where their billing waits it says
      // the price after that, so what they pay until then comes with the row.
      paysCents:
        waits || billingWaits ? undefined : shown.newRecurringAmountCents,
    });

    try {
      // What the preview said goes back with it (`membershipChangeInput`, the
      // one Your membership sends too):
      // - `prorationDate`, or Stripe re-runs the calc against Date.now() and
      //   a slow clicker is charged another amount than they confirmed.
      // - `quote`, for a switch into yearly billing, which cannot be pinned
      //   that way, and for a plan change that leaves it (C(b)), charged at a
      //   yearly price the price check never reads (Codex-2hxff.96, .103).
      // - `newRecurringAmountCents`, since every change bills the price read
      //   at confirm (review C1 cycle 2 L4, cycle 3 L4-a).
      // Any of them moved is refused as an expired preview, below.
      const result = await changeSubscriptionTier(
        membershipChangeInput(
          needs.org().id,
          { tierId: to.id, interval: needs.interval() },
          shown
        )
      );
      if (!result.success) {
        putBack();
        // `in` narrows to the failure: apps/web is not `strict`, so the
        // `!result.success` above does not.
        if ('code' in result && result.code === 'TIER_CHANGE_PREVIEW_EXPIRED') {
          // The preview is only good for 10 minutes, or a switch to yearly
          // billing's figures moved since it (Codex-2hxff.15, .96), and nothing
          // changed: show a fresh one and ask again, so the subscriber pays
          // what they confirmed.
          await ask(to, m.subscription_tier_change_preview_expired());
          return;
        }
        const failure = failureOf(result);
        const asks = stepForRefusal(failure.detailsCode);
        if (asks) {
          // A move was made elsewhere since the preview: ask its question.
          preview = null;
          step = asks;
          return;
        }
        const refusal = describeRefusal(failure, 'change', needs.org().name);
        // A waiting move's confirm that a retry can fix keeps the plain
        // "We couldn't change your plan." beside Switch on… (page 1 state 3):
        // nothing was written, so pressing it again is safe.
        switchError =
          waits && refusal.retryable
            ? m.pricing_refusal_change_refused()
            : refusal.message;
        switchRetryable = refusal.retryable;
        if (refusal.refreshPlans) invalidateAll();
        return;
      }
      if (waits || billingWaits) {
        // The server's row carries what waits, for the notice and the cards.
        standing.take(result.data);
      } else {
        // A change now replaces any waiting move (a same-price switch, Q4);
        // the optimistic flip above stands, as before.
        standing.moveReplaced();
      }
      close();
      await tellTheRest();
    } catch (error) {
      logger.warn('pricing: a plan change got no answer', {
        error: error instanceof Error ? error.message : String(error),
      });
      // No answer is not "it failed": the change, and its proration charge,
      // may have gone through. So neither roll back nor offer a retry that
      // could charge again: say so, and re-read the plan, which the page
      // re-seeds from the fresh payload. Fixed copy (Codex-2hxff.69).
      switchError = m.pricing_refusal_change_unconfirmed();
      switchRetryable = false;
      // Whether the upgrade went through is unknown, so the line saying
      // the member is still on their plan would not be true.
      clearedMove = null;
      try {
        await invalidateAll();
      } catch (refreshError) {
        // The re-read failed too: still "couldn't confirm", but the page was
        // not refreshed, so the copy asks for a reload instead of saying so.
        logger.warn(
          'pricing: re-reading the plan after an unconfirmed change failed',
          {
            error:
              refreshError instanceof Error
                ? refreshError.message
                : String(refreshError),
          }
        );
        switchError = m.pricing_refusal_change_unconfirmed_reload();
      }
    } finally {
      switching = null;
    }
  }

  /**
   * Where focus goes as the dialog closes (W6): Keep's outcome line when the
   * dialog's own Keep set one (it took focus as it appeared, and Melt calls
   * this a moment later; `chooseTier` and `chooseInterval` clear it on every
   * open, so a line set now came from this dialog), else back to the button
   * that opened it while it can still take focus (Cancel, Escape, a change
   * refused), else the notice's Keep (a change set to wait swaps the button
   * for a disabled "Starts {date}"), else the current plan's Manage plan
   * link: an upgrade, or a switch into yearly, turns the card's button into a
   * disabled "Current plan" in another branch, and nothing waits (C2-W2).
   * Without it, focus fell to <body>.
   */
  function closeFocus(): HTMLElement | null {
    if (keep.outcome) return places.outcome();
    if (opener?.isConnected && !opener.matches(':disabled')) return opener;
    return places.keep() ?? places.manage();
  }

  return {
    get open() {
      return open;
    },
    /** The dialog's own way out: Escape, or a press outside it. */
    set open(next: boolean) {
      open = next;
    },
    get tier() {
      return tier;
    },
    get preview() {
      return preview;
    },
    get previewLoading() {
      return previewLoading;
    },
    get previewError() {
      return previewError;
    },
    get notice() {
      return notice;
    },
    get noticeTone() {
      return noticeTone;
    },
    get upgrade() {
      return upgrade;
    },
    get step() {
      return step;
    },
    get keeping() {
      return keeping;
    },
    get keepError() {
      return keepError;
    },
    get switching() {
      return switching;
    },
    get switchError() {
      return switchError;
    },
    get clearedMove() {
      return clearedMove;
    },
    get replacing() {
      return replacing;
    },
    get refusedForGood() {
      return refusedForGood;
    },
    chooseTier,
    chooseInterval,
    ask,
    keepPlan,
    startFirstStep,
    confirm,
    close,
    closeFocus,
  };
}
