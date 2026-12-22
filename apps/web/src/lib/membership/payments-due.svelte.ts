/**
 * The payment dot's fact, live (Codex-4mxee.10.7; home-you U2): what is past
 * due at this org, read from the browser's subscription collection and the
 * org's course plans beside it. Both are filled by the layout's one refresh
 * (`loadSubscriptionFromServer`) and kept by the version check, so this pays
 * no read of its own and never polls: a webhook's bump refreshes them, and the
 * dot goes when the payment goes through. On the server, and until the
 * collections answer, nothing is due (no dot, never a wrong one).
 */
import { useLiveQuery } from '$lib/collections';
import {
  type OrgCoursePlansItem,
  orgCoursePlansCollection,
  type SubscriptionItem,
  subscriptionCollection,
} from '$lib/collections/subscription';
import { type DuePlan, duePlans } from './payment-due';

export function usePaymentsDue(orgId: () => string | null | undefined): {
  readonly due: DuePlan[];
} {
  const memberships = subscriptionCollection
    ? useLiveQuery((q) => q.from({ sub: subscriptionCollection }), undefined, {
        ssrData: [] as SubscriptionItem[],
      })
    : null;
  const coursePlans = orgCoursePlansCollection
    ? useLiveQuery(
        (q) => q.from({ plans: orgCoursePlansCollection }),
        undefined,
        {
          ssrData: [] as OrgCoursePlansItem[],
        }
      )
    : null;
  const due = $derived.by(() => {
    const id = orgId();
    if (!id) return [];
    const membership = ((memberships?.data ?? []) as SubscriptionItem[]).find(
      (item) => item.organizationId === id
    );
    const plans = ((coursePlans?.data ?? []) as OrgCoursePlansItem[]).find(
      (item) => item.organizationId === id
    );
    return duePlans(membership, plans);
  });
  return {
    get due() {
      return due;
    },
  };
}
