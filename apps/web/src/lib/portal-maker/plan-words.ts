/**
 * What a monthly and a yearly price can't be while somebody pays it. Said beside
 * the price before anything is typed, and again where another one stands in the
 * way of a publish: from one place, so that the two never differ. PURE.
 *
 * WHO PAYS GOES ON AS THEY ARE. A price can be taken away and put back as it
 * was. Another one would have to reach them, and nothing does that from here.
 */
import type {
  PortalDoc,
  PortalDocPrice,
  PortalPayers,
} from '@codex/shared-types';
import type { PortalAround } from '@codex/validation/pure';
import { formatCleanPrice } from '$lib/page-builder/offer-paths';
import * as m from '$paraglide/messages';

export type Plan = PortalAround['plan'];
const INTERVALS = ['monthly', 'yearly'] as const;
type Interval = (typeof INTERVALS)[number];
type Prices = Pick<PortalDocPrice, Interval>;

const isSold = ({ monthly, yearly }: Prices): boolean =>
  monthly !== null || yearly !== null;
/** What it is sold for, or was until it was taken away. */
const pricesOf = ({ now, last }: Plan): Prices | null =>
  isSold(now) ? now : last;

/** `portalNeeds` says that one of the two is held (`plan`), and this which. */
export const heldIn = (next: Prices, plan: Plan): Interval[] =>
  INTERVALS.filter(
    (one) =>
      next[one] !== null &&
      next[one] !== pricesOf(plan)?.[one] &&
      plan.payers[one] > 0
  );

/** "12 people pay £15 a month. While they do, that price can’t be changed." */
function saidOf(which: readonly Interval[], plan: Plan): string {
  const prices = pricesOf(plan);
  if (!prices || !which.length) return '';
  const pay = which.map((one) => {
    const count = plan.payers[one];
    const price = formatCleanPrice(prices[one] ?? 0);
    if (one === 'monthly')
      return count === 1
        ? m.portal_maker_plan_month_one({ price })
        : m.portal_maker_plan_month({ count, price });
    return count === 1
      ? m.portal_maker_plan_year_one({ price })
      : m.portal_maker_plan_year({ count, price });
  });
  const both = which.length > 1;
  const stays = isSold(plan.now)
    ? both
      ? m.portal_maker_plan_stays_both()
      : m.portal_maker_plan_stays()
    : both
      ? m.portal_maker_plan_again_both()
      : m.portal_maker_plan_again();
  return [...pay, stays].join(' ');
}

/** Before anything is typed. '' when nobody pays, or no such price can be set at all. */
export const planStays = (plan: Plan): string =>
  plan.ready
    ? saidOf(
        INTERVALS.filter((one) => plan.payers[one] > 0),
        plan
      )
    : '';

/** Why it can't go on sale at this price, and the one press that puts it right. */
export function planHeld(
  next: Prices,
  plan: Plan
): { text: string; act: string; mend: (doc: PortalDoc) => void } {
  const prices = pricesOf(plan);
  const sold = isSold(plan.now);
  // Both, always: the year goes with the month until somebody writes it.
  const mend = ({ price }: PortalDoc) => {
    price.monthly = prices?.monthly ?? null;
    price.yearly = prices?.yearly ?? null;
  };
  const monthly = formatCleanPrice(prices?.monthly ?? 0);
  const yearly = formatCleanPrice(prices?.yearly ?? 0);
  if (!plan.ready)
    return {
      text: sold
        ? m.portal_maker_check_plan_now({ monthly, yearly })
        : m.portal_maker_check_plan_not(),
      act: sold ? m.portal_maker_out_put_back() : m.portal_maker_act_plan_off(),
      mend: sold
        ? mend
        : ({ price }) => {
            price.monthly = null;
            price.yearly = null;
          },
    };
  return {
    text: saidOf(heldIn(next, plan), plan) || m.portal_maker_check_plan_not(),
    act: !prices
      ? m.portal_maker_act_plan_off()
      : sold
        ? m.portal_maker_out_put_back()
        : m.portal_maker_plan_make({ monthly, yearly }),
    mend,
  };
}

/** Taken away: what that is to those who pay. '' when nobody does. */
export function planOff({ monthly, yearly }: PortalPayers): string {
  const count = monthly + yearly;
  if (!count) return '';
  return count === 1
    ? m.portal_maker_plan_off_one()
    : m.portal_maker_plan_off({ count });
}
