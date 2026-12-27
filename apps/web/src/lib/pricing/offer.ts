/**
 * A space's plans as an offer: what each costs by the month and by the year,
 * what a year saves, which one is recommended, and the address that brings
 * somebody back to the one they pressed. Plain arithmetic over the plans the
 * pricing page reads, for either look. Prices are in pence.
 */
import type { SubscriptionTier } from '$lib/types';
import * as m from '$paraglide/messages';

export type BillingInterval = 'month' | 'year';

/** What paying for a year saves on twelve months, in whole percent. */
export function savingsPercent(
  tier: Pick<SubscriptionTier, 'priceMonthly' | 'priceAnnual'>
): number {
  const monthlyTotal = tier.priceMonthly * 12;
  if (monthlyTotal <= 0) return 0;
  return Math.round(((monthlyTotal - tier.priceAnnual) / monthlyTotal) * 100);
}

/** The most that a year saves on any of them. */
export function maxAnnualSavings(tiers: readonly SubscriptionTier[]): number {
  if (tiers.length === 0) return 0;
  return Math.max(0, ...tiers.map((tier) => savingsPercent(tier)));
}

export function tierPrice(
  tier: Pick<SubscriptionTier, 'priceMonthly' | 'priceAnnual'>,
  interval: BillingInterval
): number {
  return interval === 'month' ? tier.priceMonthly : tier.priceAnnual;
}

/** The one its creator chose, else the middle one in their order. */
export function recommendedOf(
  tiers: readonly SubscriptionTier[]
): SubscriptionTier | null {
  if (tiers.length === 0) return null;
  const explicit = tiers.find((tier) => tier.isRecommended);
  if (explicit) return explicit;
  const sorted = [...tiers].sort((a, b) => a.sortOrder - b.sortOrder);
  return sorted[Math.floor(sorted.length / 2)] ?? sorted[0] ?? null;
}

/**
 * Signing in, and then back to this plan on this billing, and to the piece
 * whose paywall led here (`?for=`), if one did. The page starts the checkout
 * by itself when it is opened with a plan by somebody signed in.
 */
export function signInToSubscribe(
  at: Pick<URL, 'pathname' | 'searchParams'>,
  tierId: string,
  interval: BillingInterval
): string {
  const piece = at.searchParams.get('for');
  const back = `${at.pathname}?tierId=${encodeURIComponent(tierId)}&billingInterval=${encodeURIComponent(interval)}${piece ? `&for=${encodeURIComponent(piece)}` : ''}`;
  return `/login?redirect=${encodeURIComponent(back)}`;
}

/** The page's address without the plan that opens a checkout; what else it says stays. */
export function withoutPlan({
  pathname,
  searchParams,
}: Pick<URL, 'pathname' | 'searchParams'>): string {
  const rest = new URLSearchParams(searchParams);
  rest.delete('tierId');
  return rest.size > 0 ? `${pathname}?${rest}` : pathname;
}

/** The length of everything in the space, as a number and the unit that names it. */
export interface Runtime {
  value: string;
  unit: 'hours' | 'minutes';
}

/**
 * Split into a bare NUMBER and the unit that names it: under an hour the unit
 * is minutes and its label says so. A value that carried its own unit read
 * "55m / HOURS" on the page.
 */
export function runtimeOf(totalSeconds: number): Runtime {
  const hours = totalSeconds / 3600;
  if (hours < 1) {
    return {
      value: String(Math.max(1, Math.round(totalSeconds / 60))),
      unit: 'minutes',
    };
  }
  return {
    value: hours % 1 === 0 ? String(Math.round(hours)) : hours.toFixed(1),
    unit: 'hours',
  };
}

/** Its label: singular only at exactly one whole unit. */
export function runtimeLabel(runtime: Runtime): string {
  if (runtime.unit === 'minutes') {
    return runtime.value === '1'
      ? m.pricing_catalogue_stat_minutes_one()
      : m.pricing_catalogue_stat_minutes_other();
  }
  return runtime.value === '1'
    ? m.pricing_catalogue_stat_hours_one()
    : m.pricing_catalogue_stat_hours_other();
}
