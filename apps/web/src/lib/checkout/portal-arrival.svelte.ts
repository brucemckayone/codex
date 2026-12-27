/**
 * Back from paying for a portal, for either look (Codex-2pryk.2.4.4): which
 * state the waiting room is in, and when it asks again. The load sends them
 * into the portal the moment it is theirs, so reaching this page at all means
 * it is not there YET, or never will be. Each look draws the states.
 *
 *   notice        they had it already, and this second payment is being
 *                 refunded (Codex-o4jvw; owner decision 2026-10-22, "Say it
 *                 plainly"): its words, and the way in
 *   inactive      refunded, or held by a dispute
 *   unrecorded    paid, and nothing will record it (Codex-2hxff.81; owner
 *                 decision 2026-10-27, "Say we're on it"): support has been
 *                 told, and matches it by the reference. Never asked again
 *   unasked       opened with no payment behind it: nothing to wait for
 *   confirming    not there yet, and asking
 *   late          the checks ran out: Check again
 *
 * The checks are capped (`CappedChecks`; owner decision 2026-10-26, "Capped,
 * then a button"): about six in the first minute, only while the tab is seen.
 *
 * Call it as the component is made: it holds effects.
 */
import { invalidate } from '$app/navigation';
import type { NotRecorded } from '$lib/server/checkout-verify';
import { CappedChecks } from '$lib/utils/capped-checks.svelte';
import * as m from '$paraglide/messages';
import { readAgainOnceSentTo } from './what-they-hold.svelte';

/** What this second payment was for. */
type PortalDuplicate =
  | { kind: 'purchase' }
  | { kind: 'subscription' }
  | {
      kind: 'tier';
      organizationName: string;
      /** The plan they keep. */
      keptTierName: string;
      /** The plan this payment was for, where it is not the one kept. */
      otherTierName: string | null;
    };

/** What the load brought, and brings again at every check. */
export interface PortalArrivalGiven {
  courseTitle: string;
  dashboardPath: string;
  /** They came back from Stripe, and did not just open this address. */
  arrivedFromStripe: boolean;
  duplicate: PortalDuplicate | null;
  inactive: boolean;
  notRecorded: NotRecorded | null;
}

export type PortalView =
  | 'notice'
  | 'inactive'
  | 'unrecorded'
  | 'unasked'
  | 'confirming'
  | 'late';

export interface PortalNotice {
  title: string;
  body: string;
  goTo: { href: string; label: string };
  /** They paid for another plan than the one they keep: where that is changed. */
  changePlanHint: string | null;
}

/** The owner's words for a second payment, by what it was for. */
function noticeOf(given: PortalArrivalGiven): PortalNotice | null {
  const { duplicate, courseTitle } = given;
  if (!duplicate) return null;
  const toPortal = {
    href: given.dashboardPath,
    label: m.checkout_duplicate_go_to({ name: courseTitle }),
  };
  switch (duplicate.kind) {
    case 'purchase':
      return {
        title: m.checkout_duplicate_title({ item: courseTitle }),
        body: m.checkout_duplicate_description(),
        goTo: toPortal,
        changePlanHint: null,
      };
    case 'subscription':
      return {
        title: m.subscription_duplicate_course_title({ course: courseTitle }),
        body: m.subscription_duplicate_description(),
        goTo: toPortal,
        changePlanHint: null,
      };
    case 'tier':
      return {
        title: m.subscription_duplicate_title({
          org: duplicate.organizationName,
          tier: duplicate.keptTierName,
        }),
        body: m.subscription_duplicate_description(),
        goTo: {
          href: '/',
          label: m.checkout_duplicate_go_to({
            name: duplicate.organizationName,
          }),
        },
        changePlanHint: duplicate.otherTierName
          ? m.subscription_duplicate_change_plan_hint({
              tier: duplicate.otherTierName,
            })
          : null,
      };
  }
}

export function portalArrival(given: () => PortalArrivalGiven) {
  const checks = new CappedChecks(() => invalidate('journey:entitlement'));
  const notice = $derived(noticeOf(given()));

  const view = $derived.by((): PortalView => {
    const { inactive, notRecorded, arrivedFromStripe } = given();
    if (notice) return 'notice';
    if (inactive) return 'inactive';
    if (notRecorded) return 'unrecorded';
    if (!arrivedFromStripe) return 'unasked';
    return checks.exhausted ? 'late' : 'confirming';
  });

  // Only where a payment is still on its way: every other state is final, and
  // one of them would tell support again at each ask. A boolean, so the effect
  // starts again only when it flips: every check hands the page new data, and
  // an effect that read the data itself would start again at each one.
  const waiting = $derived(view === 'confirming' || view === 'late');

  $effect(() => {
    if (!waiting) return;
    return checks.start();
  });

  // The load sends them inside the moment it is theirs: this page never says so.
  readAgainOnceSentTo(() => (waiting ? given().dashboardPath : null));

  return {
    get view() {
      return view;
    },
    get notice() {
      return notice;
    },
    /** What support matches this payment by, where nothing will record it. */
    get reference() {
      return given().notRecorded?.reference ?? null;
    },
    get checking() {
      return checks.checking;
    },
    /** Check again: one ask a press, and none while one is out. */
    checkAgain() {
      void checks.checkOnce();
    },
  };
}
