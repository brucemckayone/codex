/**
 * A payment that did not go through, outside Your membership
 * (Codex-4mxee.10.7; home-you round U2, kit/you2.js `failuresOf`, `line`):
 * the fact the dot and the calm lines say, and their words.
 *
 * THE FACT is "a plan at this org is past due": the membership's status in
 * the browser's subscription collection, or any of the org's course plans'
 * (the collection's `orgCoursePlansCollection`, filled by the same refresh).
 * So no page pays a read for the dot; the webhook's version bump refreshes
 * both, and the dot goes when the payment goes through. Unknown is never
 * "due": no dot, never a wrong one.
 *
 * Inside the org these REPLACE `HealthBanner` (owner, U2); the platform's own
 * pages keep it.
 */
import type {
  OrgCoursePlansItem,
  SubscriptionItem,
} from '$lib/collections/subscription';
import { formatPrice, formatSentenceDate } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import { andList } from './and-list';
import type { SayPrice } from './plan';

export interface DuePlan {
  kind: 'membership' | 'course';
  /** Our plan row's id (the course subscription's); the org's id for the membership. */
  id: string;
  name: string;
}

/** Every plan of this org's that is past due: the membership first. */
export function duePlans(
  membership:
    | Pick<SubscriptionItem, 'status' | 'tier' | 'organizationId'>
    | null
    | undefined,
  coursePlans: Pick<OrgCoursePlansItem, 'plans'> | null | undefined
): DuePlan[] {
  const out: DuePlan[] = [];
  if (membership?.status === 'past_due') {
    out.push({
      kind: 'membership',
      id: membership.organizationId,
      name: membership.tier.name,
    });
  }
  for (const plan of coursePlans?.plans ?? []) {
    if (plan.status === 'past_due') {
      out.push({ kind: 'course', id: plan.id, name: plan.title });
    }
  }
  return out;
}

/** What You says to a screen reader while payments are due. */
export function dueBadgeLabel(count: number): string {
  return count === 1
    ? m.frame_badge_payment()
    : m.frame_badge_payments({ count: String(count) });
}

/** A stable key of what is due: a line is drawn again only when it changes. */
export function dueKey(due: readonly DuePlan[]): string {
  return due.map((plan) => `${plan.kind}:${plan.id}`).join('|');
}

const capital = (words: string) =>
  words.charAt(0).toUpperCase() + words.slice(1);

/**
 * The calm line's words, and where its link goes ("Change your card" or, for
 * several, "See them"); null with nothing due. `retryAt`: Stripe's next try
 * of the one plan due, when the card read has it ("while we try again"
 * without it).
 *
 * `where: 'piece'`: a piece's page, where the membership is what opens the
 * piece: only the membership's own payment is said there.
 */
export function payLine(
  due: readonly DuePlan[],
  retryAt: string | null,
  where: 'foryou' | 'piece'
): { text: string; go: string } | null {
  if (where === 'piece') {
    if (!due.some((plan) => plan.kind === 'membership')) return null;
    return {
      text: retryAt
        ? m.pay_line_piece({ date: formatSentenceDate(retryAt) })
        : m.pay_line_piece_soon(),
      go: m.pay_line_card(),
    };
  }
  const [one] = due;
  if (!one) return null;
  if (due.length > 1) {
    return {
      text: m.pay_line_many({
        count: capital(
          m.you_numbers().split('|')[due.length] ?? String(due.length)
        ),
        plans: andList(due.map((plan) => plan.name)),
      }),
      go: m.pay_line_see(),
    };
  }
  return {
    text: retryAt
      ? m.pay_line_one({ plan: one.name, date: formatSentenceDate(retryAt) })
      : m.pay_line_one_soon({ plan: one.name }),
    go: m.pay_line_card(),
  };
}

/** One failed payment, as Your membership's banner names it. */
export interface Failure {
  kind: 'membership' | 'course';
  name: string;
  cents: number;
  /** Stripe's next try, from the card read; null until it answers. */
  retryAt: string | null;
}

/**
 * Your membership's one banner for every failed payment (U2): one plan says
 * its price and Stripe's next try; several are named together.
 */
export function bannerOf(
  fails: readonly Failure[],
  say: SayPrice = formatPrice
): string | null {
  const [one] = fails;
  if (!one) return null;
  if (fails.length > 1) {
    return m.membership_banner_many({
      count: capital(
        m.you_numbers().split('|')[fails.length] ?? String(fails.length)
      ),
      list: andList(
        fails.map((fail) =>
          m.membership_banner_item({
            plan: fail.name,
            price: say(fail.cents),
          })
        )
      ),
    });
  }
  const price = say(one.cents);
  const date = one.retryAt ? formatSentenceDate(one.retryAt) : null;
  if (one.kind === 'membership') {
    return date
      ? m.membership_banner_member({ price, date })
      : m.membership_banner_member_soon({ price });
  }
  return date
    ? m.membership_banner_plan({ price, plan: one.name, date })
    : m.membership_banner_plan_soon({ price, plan: one.name });
}
