/**
 * Back from paying for a piece, for either look (Codex-2hxff.22): which state
 * the page is in, when it asks again, and what it refreshes once it is theirs.
 * It confirms against OUR record of the purchase, not Stripe's `complete`
 * alone. Each look draws the states; none works one out again.
 *
 *   arriving     Stripe says paid and our record is not there yet: the load is
 *                writing it now (`unlock`, the webhook's own completion; owner
 *                decision 2026-10-26, "Unlock on arrival")
 *   unlocked     theirs. The library's list is refreshed, once
 *   late         still not recorded once the checks ran out: Check again
 *   unrecorded   refused for good (Codex-2hxff.81; owner decision 2026-10-27,
 *                "Say we're on it"). Support has been told, and `reference` is
 *                what they match it by. Never asked again: each ask would tell
 *                them again
 *   duplicate    a second payment for what they own, being refunded
 *                (Codex-o4jvw)
 *   inactive     refunded, or held by a dispute
 *   expired      not finished in time: nothing was taken
 *   error        the read failed in a way asking again will not change, or it
 *                was not paid
 *   confirming   no answer yet, or a session still open
 *   almost       the same, once the checks ran out: Check again
 *
 * The checks are capped (`CappedChecks`; owner decision 2026-10-26, "Capped,
 * then a button"): about six in the first minute, only while the tab is seen.
 *
 * Call it as the component is made: it holds effects.
 */
import type { CheckoutSessionVerifyResult } from '@codex/purchase';
import { invalidate } from '$app/navigation';
import { invalidateCollection } from '$lib/collections';
import type { NotRecorded } from '$lib/server/checkout-verify';
import { CappedChecks } from '$lib/utils/capped-checks.svelte';
import { readAgainOnceTheirs } from './what-they-hold.svelte';

/** What the page needs of the verify read. */
export type PieceVerification = Pick<
  CheckoutSessionVerifyResult,
  | 'sessionStatus'
  | 'state'
  | 'content'
  | 'duplicatePayment'
  | 'amountTotalCents'
> & {
  purchase?: Pick<
    NonNullable<CheckoutSessionVerifyResult['purchase']>,
    'id' | 'amountPaidCents' | 'purchasedAt'
  >;
};

/** The completion's answer: the session as read after, refused for good, or null when it failed otherwise. */
type Completion = PieceVerification | NotRecorded | null;

/** What the load brought, and brings again at every check. */
export interface PieceArrivalGiven {
  /** Null where the read failed. */
  verification: PieceVerification | null;
  /** It failed in a way asking again will not change (a 4xx). */
  verifyFailed: boolean;
  /** The arrival's completion, streamed by the load while our record is missing. */
  unlock: Promise<Completion> | null;
}

export type PieceView =
  | 'duplicate'
  | 'unlocked'
  | 'arriving'
  | 'late'
  | 'unrecorded'
  | 'inactive'
  | 'expired'
  | 'error'
  | 'confirming'
  | 'almost';

/**
 * A `NotRecorded`, told apart by its literal, never by the field alone: a
 * `kind` a verify result gains later must not read as "we're on it". The same
 * test as `isNotRecorded` in $lib/server/checkout-verify, which nothing in a
 * browser may import as it runs.
 */
function isNotRecorded(answer: Completion): answer is NotRecorded {
  return (
    answer !== null && (answer as { kind?: unknown }).kind === 'not_recorded'
  );
}

export function pieceArrival(given: () => PieceArrivalGiven) {
  const unlock = $derived(given().unlock);

  // The answer of the load's completion call, for the promise it answered:
  // each check runs the load again, which streams a new one while our record
  // is still missing.
  let unlockAnswer = $state.raw<{
    for: Promise<Completion>;
    result: Completion;
  } | null>(null);
  /** Refused for good. It stands for the life of the page. */
  let notRecorded = $state.raw<NotRecorded | null>(null);

  $effect(() => {
    const pending = unlock;
    if (!pending) return;
    let live = true;
    pending.then(
      (result) => {
        if (!live) return;
        unlockAnswer = { for: pending, result };
        if (isNotRecorded(result)) notRecorded = result;
      },
      () => {
        if (live) unlockAnswer = { for: pending, result: null };
      }
    );
    return () => {
      live = false;
    };
  });

  /** The completion call is still on its way. */
  const unlocking = $derived(!!unlock && unlockAnswer?.for !== unlock);
  // Not reactive: only `current` reads and writes it.
  let lastKnown: PieceVerification | null = null;
  /**
   * The freshest read: the completion's answer, else the load's own. A check
   * whose read failed for now (a 5xx or a rate limit leaves it null) is no
   * news, not a step back: the last answer stands, so "Payment received"
   * never drops back to "Confirming…".
   */
  const current = $derived.by(() => {
    const answered =
      unlock && unlockAnswer?.for === unlock ? unlockAnswer.result : null;
    const fresh =
      answered && !isNotRecorded(answered) ? answered : given().verification;
    if (fresh) lastKnown = fresh;
    return fresh ?? lastKnown;
  });

  // Waiting: paid and not recorded yet, a session still open, or no answer yet
  // (a read that failed for now). Paused while a completion call is out, so a
  // check never races the one before it. Never once a completion was refused
  // for good: each check would ask again, and alert support again.
  const waiting = $derived(
    !given().verifyFailed &&
      !notRecorded &&
      (current === null ||
        current.state === 'recording' ||
        current.state === 'open')
  );
  const checks = new CappedChecks(() => invalidate('checkout:verify'));

  $effect(() => {
    if (!waiting || unlocking) return;
    return checks.start();
  });

  const view = $derived.by((): PieceView => {
    if (given().verifyFailed) return 'error';
    switch (current?.state) {
      case 'duplicate':
        // The notice names the item; our row always joins it.
        return current.content ? 'duplicate' : 'error';
      case 'unlocked':
        return 'unlocked';
      case 'refunded':
      case 'paused':
        return 'inactive';
      case 'expired':
        return 'expired';
      case 'unpaid':
        return 'error';
      case 'recording':
        if (notRecorded) return 'unrecorded';
        return checks.exhausted ? 'late' : 'arriving';
      default:
        return checks.exhausted ? 'almost' : 'confirming';
    }
  });

  // Once, when it unlocks (WEB-04): their next stop is usually the library.
  let libraryRefreshed = false;
  $effect(() => {
    if (view !== 'unlocked' || libraryRefreshed) return;
    libraryRefreshed = true;
    void invalidateCollection('library');
  });
  readAgainOnceTheirs(() => view === 'unlocked');

  const checking = $derived(checks.checking || unlocking);

  return {
    get view() {
      return view;
    },
    get content() {
      return current?.content;
    },
    /** Our record's amount, or Stripe's while our record is on its way. */
    get amountCents() {
      return current?.purchase?.amountPaidCents ?? current?.amountTotalCents;
    },
    /** What support matches this payment by, once nothing will record it. */
    get reference() {
      return notRecorded?.reference ?? null;
    },
    /** A check, or the completion call it started, is still out. */
    get checking() {
      return checking;
    },
    /** Check again: one ask a press, and none while one is out. */
    checkAgain() {
      if (!checking) void checks.checkOnce();
    },
  };
}
