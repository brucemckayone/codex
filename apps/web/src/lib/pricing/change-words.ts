/**
 * What the change-plan dialog says (Codex-2hxff.16, .97), from the preview's
 * own figures and what the member holds, for either look. Pure: a look draws
 * these where it likes and says none of them its own way.
 *
 * `say` is how a price is written in the summary and on the button; a price
 * inside a sentence is `priceInWords`.
 */
import type { SayPrice } from '$lib/membership/plan';
import type { PendingTierChange, TierChangePreview } from '$lib/types';
import {
  formatPrice,
  formatPriceCompact,
  formatSentenceDate,
} from '$lib/utils/format';
import * as m from '$paraglide/messages';
import type { Change } from './change.svelte';
import { emphasise, type MessagePart } from './emphasis';
import type { BillingInterval } from './offer';
import type { Standing } from './standing.svelte';

type Named = { id: string; name: string };
type Moving = Pick<PendingTierChange, 'kind' | 'tierName' | 'effectiveAt'>;

/**
 * A price inside a sentence, as the waiting lines are drawn: "£12 a month",
 * with pence only when there are some (Codex-2hxff.97). The summary keeps
 * "£12.00/mo".
 */
export function priceInWords(cents: number): string {
  return cents % 100 === 0 ? formatPriceCompact(cents) : formatPrice(cents);
}

export function changeTitle(
  change: Pick<Change, 'step' | 'preview' | 'upgrade' | 'replacing'> & {
    tier: Named | null;
  },
  held: Pick<Standing, 'tierId'>,
  interval: BillingInterval
): string {
  const { tier, preview } = change;
  if (!tier) return '';
  switch (change.step) {
    case 'keep_first':
      return m.pricing_change_title_upgrade({ plan: tier.name });
    case 'interval_while_moving':
      return interval === 'year'
        ? m.pricing_change_title_billing_year()
        : m.pricing_change_title_billing_month();
    case 'two_steps':
      return m.pricing_change_title_two_steps_year({ plan: tier.name });
  }
  // Leaving yearly billing waits for the year's end (Codex-2hxff.97): the
  // same plan is a billing switch, another plan is "billed monthly".
  if (preview?.billingChange && preview.takesEffect === 'period_end') {
    return tier.id === held.tierId
      ? m.pricing_change_title_billing_month()
      : m.pricing_change_title_two_steps_month({ plan: tier.name });
  }
  if (preview?.takesEffect === 'period_end') {
    return change.replacing
      ? m.pricing_change_title_instead({ plan: tier.name })
      : m.pricing_change_title_switch({ plan: tier.name });
  }
  return (preview ? preview.isUpgrade : change.upgrade)
    ? m.pricing_change_title_upgrade({ plan: tier.name })
    : m.pricing_change_title_switch({ plan: tier.name });
}

/**
 * A dearer plan while a move waits, step 1 (page 1 state 6): Continue keeps
 * the current plan (no money moves), then the usual upgrade preview is fair
 * to the penny.
 */
export function keepFirstWords(move: Moving, to: Named): MessagePart[] {
  const date = formatSentenceDate(move.effectiveAt);
  return move.kind === 'billing'
    ? emphasise(m.pricing_change_keep_first_billing, { date, plan: to.name }, [
        'date',
      ])
    : emphasise(
        m.pricing_change_keep_first,
        { movingTo: move.tierName, date, plan: to.name },
        ['movingTo']
      );
}

/** A billing switch while a move waits (Q3, page 1 state 12). */
export function whileMovingWords(move: Moving, planName: string): string {
  return m.pricing_change_interval_while_moving({
    movingTo: move.tierName,
    date: formatSentenceDate(move.effectiveAt),
    currentPlan: planName,
  });
}

/**
 * A cheaper plan on yearly billing, from monthly (T1, page 1 state 10): the
 * plan first, on the monthly billing the member has now. Only that way round
 * takes two steps (contract 90bef17e): leaving yearly billing waits for the
 * year's end (Codex-2hxff.97), so there is no "to monthly" second step.
 */
export function twoStepsWords(
  to: Named,
  held: Pick<Standing, 'planName' | 'periodEnd'>
): MessagePart[][] {
  return [
    emphasise(
      m.pricing_change_two_steps_first,
      {
        target: m.pricing_change_plan_on_billing_month({ plan: to.name }),
        currentPlan: held.planName,
        date: held.periodEnd ? formatSentenceDate(held.periodEnd) : '',
      },
      ['target', 'date']
    ),
    emphasise(
      m.pricing_change_two_steps_second_to_year,
      { plan: to.name, billing: m.pricing_change_billing_year() },
      ['billing']
    ),
  ];
}

/** What each period bills after, and from when. */
export function thenWords(
  preview: TierChangePreview,
  say: SayPrice = formatPrice
): { bills: string; starting: string } {
  // The monthly bill waits for the year's end (Codex-2hxff.97).
  const billing = preview.billingChange;
  if (billing) {
    return {
      bills: m.pricing_change_then_month({ price: say(billing.amountCents) }),
      starting: m.pricing_change_starting({
        date: formatSentenceDate(billing.effectiveAt),
      }),
    };
  }
  const price = say(preview.newRecurringAmountCents);
  return {
    bills:
      preview.newRecurringInterval === 'month'
        ? m.pricing_change_then_month({ price })
        : m.pricing_change_then_year({ price }),
    starting: m.pricing_change_starting({
      date: formatSentenceDate(preview.currentPeriodEnd),
    }),
  };
}

/**
 * What waits, and until when the plan is kept; null when nothing does. The
 * aside is left out where a line above it already says as much.
 */
export function waitWords(
  preview: TierChangePreview,
  to: Named,
  held: Pick<Standing, 'tierId' | 'planName' | 'pendingMove'>,
  replacing: boolean
): { line: MessagePart[]; aside: string | null } | null {
  const currentPlan = held.planName;
  const plan = to.name;
  const billing = preview.billingChange;

  if (billing) {
    // Leaving yearly billing waits for the end of the year paid for
    // (Codex-2hxff.97, states A1, B1, C1, D1): nothing is credited.
    const date = formatSentenceDate(billing.effectiveAt);
    const price = priceInWords(billing.amountCents);
    const { replaces } = preview;
    const samePlan = to.id === held.tierId;
    if (preview.takesEffect === 'now') {
      return {
        line: emphasise(
          preview.amountDueCents > 0
            ? m.pricing_change_upgrade_then_billing_month
            : m.pricing_change_same_price_then_billing_month,
          { plan, date },
          ['plan', 'date']
        ),
        aside: null,
      };
    }
    if (samePlan) {
      return {
        line: emphasise(m.pricing_change_wait_billing_month, { date, price }, [
          'date',
          'price',
        ]),
        aside: replaces ? null : m.pricing_change_wait_aside_billing(),
      };
    }
    if (replaces && replaces.tierId === to.id && replaces.interval === 'year') {
      // The same plan, waiting on yearly billing (D1): "instead of £50 a
      // year".
      return {
        line: emphasise(
          m.pricing_change_wait_billing_instead,
          {
            currentPlan,
            date,
            plan,
            price,
            movingPrice: priceInWords(replaces.amountCents),
          },
          ['currentPlan', 'date', 'plan', 'price']
        ),
        aside: null,
      };
    }
    return {
      line: emphasise(
        m.pricing_change_wait_plan_and_billing_month,
        { currentPlan, date, plan, price },
        ['currentPlan', 'date', 'plan', 'price']
      ),
      aside: replaces ? null : m.pricing_change_wait_aside({ currentPlan }),
    };
  }

  if (preview.takesEffect !== 'period_end') return null;
  // The decided line (T3): the member keeps what they paid for until the
  // renewal, so there is no credit to mention.
  const date = formatSentenceDate(preview.currentPeriodEnd);
  if (replacing && held.pendingMove) {
    return {
      line: emphasise(
        m.pricing_change_wait_instead,
        { currentPlan, date, plan, movingTo: held.pendingMove.tierName },
        ['currentPlan', 'date', 'plan']
      ),
      aside: null,
    };
  }
  return {
    line: emphasise(m.pricing_change_wait, { currentPlan, date }, [
      'currentPlan',
      'date',
    ]),
    aside: replacing ? null : m.pricing_change_wait_aside({ currentPlan }),
  };
}

/** A cheaper plan made now leaves a credit: where it goes. */
export function creditNote(preview: TierChangePreview): string | null {
  return !preview.billingChange &&
    preview.takesEffect !== 'period_end' &&
    !preview.isUpgrade &&
    preview.amountDueCents <= 0 &&
    preview.prorationLineItems.length > 0
    ? m.pricing_change_credit_note()
    : null;
}

/**
 * Step 2 refused after step 1 cleared the move (page 1 state 8): it is not
 * put back by itself.
 */
export function clearedMoveWords(
  move: Pick<PendingTierChange, 'kind' | 'tierName'>,
  planName: string
): string {
  return move.kind === 'billing'
    ? m.pricing_change_declined_after_keep_billing({ currentPlan: planName })
    : m.pricing_change_declined_after_keep({
        currentPlan: planName,
        movingTo: move.tierName,
      });
}

/** The confirm's button: from when, or what is paid now. */
export function confirmLabel(
  preview: TierChangePreview,
  say: SayPrice = formatPrice
): string {
  if (preview.takesEffect === 'period_end') {
    return m.pricing_change_confirm_on({
      date: formatSentenceDate(
        preview.billingChange?.effectiveAt ?? preview.currentPeriodEnd
      ),
    });
  }
  return preview.amountDueCents > 0
    ? m.pricing_change_confirm_pay({ amount: say(preview.amountDueCents) })
    : m.pricing_change_confirm_switch();
}
