/**
 * Your membership's reads in the browser (Codex-4mxee.10.7): the card each
 * plan pays with, the first page of receipts, what was bought here, and the
 * portal plans. Started once when the page is drawn (never during the
 * server's render, so the Stripe reads never hold the document), each
 * settled to `{ ok }` where it is made: a failed read keeps its box and says
 * so, and never rejects into the page.
 *
 * Four reads, each once per page and none per row. The api preset (100 a
 * minute per person) is shared with every other read, so nothing here is
 * re-read on hover or focus; Show all is one more page per press.
 */
import type { PlanInvoicePage, PlanPaymentMethod } from '@codex/shared-types';
import type { ForYouRead } from '$lib/for-you/types';
import { logger } from '$lib/observability';
import { listOrgPurchases } from '$lib/remote/account.remote';
import {
  getMembershipCards,
  listMembershipInvoices,
  listOrgCoursePlans,
} from '$lib/remote/subscription.remote';
import type { PurchaseListItem, UserCourseSubscription } from '$lib/types';
import { RECEIPTS_SHOWN } from './receipts';

export interface MembershipReads {
  cards: Promise<ForYouRead<PlanPaymentMethod[]>>;
  invoices: Promise<ForYouRead<PlanInvoicePage>>;
  purchases: Promise<ForYouRead<PurchaseListItem[]>>;
  plans: Promise<ForYouRead<UserCourseSubscription[]>>;
}

/** A read settled where it is made: `{ ok }`, never a rejection. */
export function settled<T>(
  part: string,
  read: () => Promise<T>
): Promise<ForYouRead<T>> {
  return Promise.resolve()
    .then(read)
    .then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => {
        logger.warn('Your membership: a part was not read', {
          part,
          error: error instanceof Error ? error.message : String(error),
        });
        return { ok: false as const };
      }
    );
}

export function startMembershipReads(organizationId: string): MembershipReads {
  return {
    cards: settled('cards', () => getMembershipCards(organizationId)),
    invoices: settled('invoices', () =>
      listMembershipInvoices({ organizationId, limit: RECEIPTS_SHOWN })
    ),
    purchases: settled('purchases', () => listOrgPurchases(organizationId)),
    plans: settled('portal plans', () => listOrgCoursePlans(organizationId)),
  };
}

/** Show all: the next page of receipts (one read per press). */
export function nextInvoices(
  organizationId: string,
  cursor: string
): Promise<ForYouRead<PlanInvoicePage>> {
  return settled('more invoices', () =>
    listMembershipInvoices({ organizationId, limit: 50, cursor })
  );
}
