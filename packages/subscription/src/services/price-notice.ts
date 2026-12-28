/**
 * The words of the notice that somebody's price changes
 * (`subscription-tier-price-change`), from the row the hourly step works on
 * (`price-moves-sweep.ts`) and what Stripe bills them today.
 */
import { buildOrgManageUrl } from '@codex/urls';
import type { PriceChangeNotice } from './pending-price-change';

export interface PriceNoticeRow {
  id: string;
  priceChangeId: string;
  name: string | null;
  planName: string | null;
  interval: 'month' | 'year';
  fromAmountCents: number;
  newAmountCents: number;
  /** The space that sells the plan. */
  orgSlug: string;
}

interface PriceNoticeDeps {
  /** The worker's `ENVIRONMENT`: the notice's link is on the space's address. */
  environment: string;
  obs: { error(message: string, metadata?: Record<string, unknown>): void };
}

const gbp = (cents: number) => `£${(cents / 100).toFixed(2)}`;

/**
 * The "from" figure is what they are billed today, read off their live item:
 * someone grandfathered pays something other than the previous list price
 * (Codex-2hxff.40).
 */
export function priceNoticeData(
  deps: PriceNoticeDeps,
  row: PriceNoticeRow,
  notice: PriceChangeNotice
): Record<string, string> {
  let fromCents = notice.currentAmountCents;
  if (fromCents === null) {
    // PriceChangeNotice says this never happens: the email may then quote a
    // figure this person is not billed.
    deps.obs.error(
      'Price moves: live price has no unit amount; quoting the previous list price',
      {
        errorId: crypto.randomUUID(),
        priceChangeId: row.priceChangeId,
        priceMoveId: row.id,
      }
    );
    fromCents = row.fromAmountCents;
  }
  return {
    userName: row.name || 'there',
    planName: row.planName || 'your subscription',
    oldPriceFormatted: gbp(fromCents),
    newPriceFormatted: gbp(row.newAmountCents),
    billingInterval: row.interval,
    effectiveDate: notice.effectiveAt.toLocaleDateString('en-GB', {
      timeZone: 'UTC',
    }),
    manageUrl: buildOrgManageUrl(deps.environment, row.orgSlug),
  };
}
