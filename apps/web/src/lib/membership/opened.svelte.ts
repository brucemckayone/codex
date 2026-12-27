/**
 * Your membership, opened (Codex-4mxee.10.7), for either look: the plan the
 * load brought and the row each write answers with; what is read here once
 * the page is drawn (the card, the receipts, what was bought, the portals'
 * plans), each settled, and asked for again by itself; every failed payment,
 * once; and Change card, which is Stripe's own page and brings them back.
 * Each look draws it.
 *
 * Three answers for each read, never two: null while it is on its way,
 * `{ ok: false }` when it was not read, and what was read.
 */
import type { PlanInvoice, PlanPaymentMethod } from '@codex/shared-types';
import { onMount } from 'svelte';
import { page } from '$app/state';
import { toast } from '$lib/components/ui/Toast';
import type { ForYouRead } from '$lib/for-you/types';
import {
  getPurchaseReceipt,
  listOrgPurchases,
  openBillingPortal,
} from '$lib/remote/account.remote';
import {
  getCurrentSubscription,
  getMembershipCards,
  listMembershipInvoices,
  listOrgCoursePlans,
} from '$lib/remote/subscription.remote';
import type {
  MembershipPageData,
  PortalLook,
} from '$lib/server/membership-page';
import type {
  CurrentSubscription,
  PurchaseListItem,
  UserCourseSubscription,
} from '$lib/types';
import { formatPrice } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import { retryOf } from './course-plans';
import { bannerOf, type Failure } from './payment-due';
import { planOf, type SayPrice } from './plan';
import { nextInvoices, settled, startMembershipReads } from './reads';
import { RECEIPTS_SHOWN, type Receipt, receiptsOf } from './receipts';

/** One card, and the plans it pays for: two plans can pay with two cards. */
export interface CardRow {
  key: string;
  card: NonNullable<PlanPaymentMethod['card']>;
  plans: string[];
  failing: boolean;
}

export interface MembershipDeps {
  /** What the load brought, read once: from then on each write's answer is the plan. */
  data: () => MembershipPageData;
  orgId: () => string;
  /** How the look says a price. */
  say?: SayPrice;
}

/** "Visa", from Stripe's "visa". */
export const brandName = (brand: string): string =>
  brand.charAt(0).toUpperCase() + brand.slice(1);

export function openMembership({
  data,
  orgId,
  say = formatPrice,
}: MembershipDeps) {
  // ── The plan (awaited) ─────────────────────────────────────────────
  const { plan: planRead, looks: looksRead } = data();
  let current = $state<CurrentSubscription | null>(
    planRead.ok ? planRead.value.current : null
  );
  const tiers = planRead.ok ? planRead.value.tiers : [];
  const plan = $derived(planOf({ current, tiers }));
  const member = $derived(plan.kind === 'member' ? plan : null);

  // ── The reads made here (streamed into their boxes) ────────────────
  let cards = $state<ForYouRead<PlanPaymentMethod[]> | null>(null);
  let purchases = $state<ForYouRead<PurchaseListItem[]> | null>(null);
  let coursePlans = $state<ForYouRead<UserCourseSubscription[]> | null>(null);
  let looks = $state<readonly PortalLook[]>([]);
  let invoices = $state<PlanInvoice[]>([]);
  let cursor = $state<string | null>(null);
  let invoicesRead = $state<'wait' | 'ok' | 'failed'>('wait');
  let loadingMore = $state(false);
  let showAll = $state(false);

  function takeInvoices(
    read: ForYouRead<{ items: PlanInvoice[]; nextCursor: string | null }>
  ) {
    if (!read.ok) {
      invoicesRead = 'failed';
      return;
    }
    invoices = read.value.items;
    cursor = read.value.nextCursor;
    invoicesRead = 'ok';
  }

  onMount(() => {
    const reads = startMembershipReads(orgId());
    void reads.cards.then((read) => {
      cards = read;
    });
    void reads.purchases.then((read) => {
      purchases = read;
    });
    void reads.plans.then((read) => {
      coursePlans = read;
    });
    void reads.invoices.then(takeInvoices);
    void looksRead.then((read) => {
      looks = read.ok ? read.value : [];
    });
  });

  // Try again: that read alone.
  async function retryCards() {
    cards = null;
    cards = await settled('cards', () => getMembershipCards(orgId()));
  }
  async function retryReceipts() {
    invoicesRead = 'wait';
    const [inv, bought] = await Promise.all([
      settled('invoices', () =>
        listMembershipInvoices({
          organizationId: orgId(),
          limit: RECEIPTS_SHOWN,
        })
      ),
      purchases?.ok
        ? Promise.resolve(purchases)
        : settled('purchases', () => listOrgPurchases(orgId())),
    ]);
    purchases = bought;
    takeInvoices(inv);
  }
  // Money moved (into yearly, paid today): that payment's receipt is new, so
  // the first page of receipts is read again. The list stays as it was until
  // the read lands, and stays if it fails (the move itself is done).
  async function paid() {
    const read = await settled('invoices', () =>
      listMembershipInvoices({ organizationId: orgId(), limit: RECEIPTS_SHOWN })
    );
    if (!read.ok) return;
    showAll = false;
    takeInvoices(read);
  }
  // A write got no answer, so what is true is read. What stood stays if that
  // fails too, and whoever asked is told so.
  async function reread(): Promise<boolean> {
    const read = await settled('plan', () => getCurrentSubscription(orgId()));
    if (read.ok) current = read.value;
    return read.ok;
  }
  async function rereadPlans(): Promise<boolean> {
    const read = await settled('portal plans', () =>
      listOrgCoursePlans(orgId())
    );
    if (read.ok) coursePlans = read;
    return read.ok;
  }
  async function retryPlans() {
    coursePlans = null;
    coursePlans = await settled('portal plans', () =>
      listOrgCoursePlans(orgId())
    );
  }

  // ── What was bought here ───────────────────────────────────────────
  const bought = $derived(purchases?.ok ? purchases.value : []);
  const boughtTitles = $derived(
    bought
      .filter((purchase) => purchase.status === 'completed')
      .map((purchase) => purchase.contentTitle ?? purchase.courseTitle ?? '')
      .filter((title) => title !== '')
  );
  const plansHeld = $derived(coursePlans?.ok ? coursePlans.value : []);

  // ── A failed payment, once for every plan ──────────────────────────
  const cardList = $derived(cards?.ok ? cards.value : null);
  const failures = $derived.by((): Failure[] => {
    const out: Failure[] = [];
    if (member?.standing === 'due' && current) {
      out.push({
        kind: 'membership',
        name: member.tierName,
        cents: member.priceCents,
        retryAt: retryOf(cardList, 'membership', current.id),
      });
    }
    for (const held of plansHeld) {
      if (held.status === 'past_due') {
        out.push({
          kind: 'course',
          name: held.course.title,
          cents: held.amountCents ?? 0,
          retryAt: retryOf(cardList, 'course', held.id),
        });
      }
    }
    return out;
  });
  const banner = $derived(bannerOf(failures, say));
  const membershipRetry = $derived(
    current ? retryOf(cardList, 'membership', current.id) : null
  );

  // ── Change card: Stripe's own page, then back here ─────────────────
  let cardOpening = $state(false);
  async function changeCard() {
    cardOpening = true;
    try {
      const { url } = await openBillingPortal({ returnUrl: page.url.href });
      window.location.assign(url);
    } catch {
      cardOpening = false;
      toast.error(m.membership_card_open_failed());
    }
  }

  // ── The cards, one row each (two plans can pay with two cards) ─────
  const cardRows = $derived.by((): CardRow[] => {
    const rows = new Map<string, CardRow>();
    for (const held of cardList ?? []) {
      if (!held.card) continue;
      const key = `${held.card.brand}:${held.card.last4}:${held.card.expMonth}:${held.card.expYear}`;
      const row = rows.get(key) ?? {
        key,
        card: held.card,
        plans: [],
        failing: false,
      };
      row.plans.push(held.planName);
      if (held.status === 'past_due') row.failing = true;
      rows.set(key, row);
    }
    return [...rows.values()];
  });
  const showPayment = $derived(
    member !== null || plansHeld.length > 0 || bought.length > 0
  );

  // ── Receipts: one list, newest first ───────────────────────────────
  const receipts = $derived(receiptsOf(invoices, cursor !== null, bought));
  const receiptsKnown = $derived(invoicesRead === 'ok' && purchases !== null);
  const receiptsShown = $derived(
    showAll ? receipts : receipts.slice(0, RECEIPTS_SHOWN)
  );

  async function more() {
    if (cursor) {
      loadingMore = true;
      const read = await nextInvoices(orgId(), cursor);
      loadingMore = false;
      if (!read.ok) {
        toast.error(m.membership_rc_failed());
        return;
      }
      invoices = [...invoices, ...read.value.items];
      cursor = read.value.nextCursor;
      showAll = true;
      return;
    }
    showAll = !showAll;
  }

  let receiptOpening = $state<string | null>(null);
  async function openPurchaseReceipt(receipt: Receipt) {
    if (receipt.source.type !== 'purchase') return;
    receiptOpening = receipt.key;
    try {
      const { receiptUrl } = await getPurchaseReceipt({
        purchaseId: receipt.source.id,
        organizationId: orgId(),
      });
      window.location.assign(receiptUrl);
    } catch {
      receiptOpening = null;
      toast.error(m.membership_receipt_failed());
    }
  }

  return {
    /** Whether the plan was read at all. */
    planRead: planRead.ok,
    tiers,
    get plan() {
      return plan;
    },
    get member() {
      return member;
    },
    /** A write answered with the membership's new row. */
    take(next: CurrentSubscription) {
      current = next;
    },
    paid,
    reread,
    rereadPlans,
    get membershipRetry() {
      return membershipRetry;
    },

    get bought() {
      return bought;
    },
    get boughtTitles() {
      return boughtTitles;
    },
    /** The portals' plans, as read. */
    get coursePlans() {
      return coursePlans;
    },
    get plansHeld() {
      return plansHeld;
    },
    get looks() {
      return looks;
    },
    retryPlans,

    get banner() {
      return banner;
    },
    changeCard,
    get cardOpening() {
      return cardOpening;
    },
    get cards() {
      return cards;
    },
    get cardList() {
      return cardList;
    },
    get cardRows() {
      return cardRows;
    },
    get showPayment() {
      return showPayment;
    },
    retryCards,

    get receipts() {
      return receipts;
    },
    get receiptsKnown() {
      return receiptsKnown;
    },
    get receiptsFailed() {
      return invoicesRead === 'failed' || (purchases !== null && !purchases.ok);
    },
    get receiptsShown() {
      return receiptsShown;
    },
    /** Stripe has more pages than were read. */
    get moreReceipts() {
      return cursor !== null;
    },
    get showAll() {
      return showAll;
    },
    get loadingMore() {
      return loadingMore;
    },
    get receiptOpening() {
      return receiptOpening;
    },
    more,
    retryReceipts,
    openPurchaseReceipt,
  };
}

export type OpenedMembership = ReturnType<typeof openMembership>;
