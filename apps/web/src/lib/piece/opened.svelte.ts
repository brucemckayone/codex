/**
 * A piece that is open: what its page's load streams, as it arrives, and the
 * few things worked out from it. One set of rules for either look: whether it
 * is theirs, how far in they are, their plan, who made it, the portals it is
 * in, and where Back goes. Call it once, as the page is made.
 *
 * One page stays mounted from piece to piece, so every read is let in only
 * while it is still the one the page holds: a slow answer about the last
 * piece never lands on this one.
 */
import { untrack } from 'svelte';
import { afterNavigate, goto, invalidate } from '$app/navigation';
import { navigating, page } from '$app/state';
import { player } from '$lib/components/player/global-player.svelte';
import type { ForYouAccess } from '$lib/for-you/types';
import type { WithdrawnDetail } from '$lib/server/content-detail';
import type { PieceMakerInfo } from '$lib/server/piece';
import { buildJourneyUrl } from '$lib/utils/subdomain';
import { useSubscriptionContext } from '$lib/utils/subscription-context.svelte';
import type { PiecePlans } from './gate';
import {
  backWord,
  NOBODY_ACCESS,
  type PieceCourse,
  portalRows,
  savedOf,
  type YourPortal,
} from './piece-page';

type Access = WithdrawnDetail['access'];
type CardAccess = { ok: true; value: ForYouAccess } | { ok: false };

/** What the page's load gives, as far as this reads it. */
export interface PieceOpened<Item = unknown> {
  content: Parameters<typeof savedOf>[0] & {
    creator?: { name?: string | null } | null;
    organization?: { slug?: string | null } | null;
    isTierGated?: boolean | null;
    isTeamOnly?: boolean | null;
    includedInTierIds?: string[] | null;
  };
  org?: { name?: string; slug?: string | null } | null;
  /** What the server could say at once: open to anybody. */
  hasAccess: boolean | null;
  /** Whether it is theirs, and its stream. Null for a stranger: there is none to ask for. */
  accessAndProgress: Promise<Access> | null;
  enableSubscriptions?: boolean;
  subscriptionContext: ReturnType<
    Parameters<typeof useSubscriptionContext>[0]
  >['subscriptionContext'];
  maker?: Promise<PieceMakerInfo | null> | null;
  /** The portals it is in. The read says null when it could not be made. */
  parentCourses?: Promise<{ courses: PieceCourse[] } | null> | null;
  /** The portals they are in, the frame's own read. Null when it could not be made. */
  yourPortals?: Promise<readonly YourPortal[] | null>;
  cardAccess: Promise<CardAccess>;
  relatedContent: Promise<Item[]>;
}

const NOTHING_YET = {
  streamingUrl: null,
  waveformUrl: null,
  readyVariants: null,
  expiresAt: null,
  revocationReason: null,
  accessCheckFailed: false,
  progress: null,
} satisfies Partial<Access>;

/** @param read - The page's data, read each time: it is another piece's after a move. */
export function createOpenedPiece<Item>(read: () => PieceOpened<Item>) {
  // ── Is it theirs ──
  /** What the server could say at once: a free piece is open before its stream is known. */
  const atOnce = (): Access & { loading: boolean } => ({
    ...NOTHING_YET,
    hasAccess: read().hasAccess === true,
    loading: !!read().accessAndProgress,
  });
  let answered = $state(untrack(atOnce));
  let asked: Promise<Access> | null = null;
  let askedOf = $state(untrack(() => read().content.id));
  /**
   * After a move to another piece, what the last one was open to is never
   * said of this one, from its first frame on. The same piece asked about
   * again keeps what it has, or a film that plays would be taken down for it.
   */
  const access = $derived(askedOf === read().content.id ? answered : atOnce());
  $effect(() => {
    const { accessAndProgress: promise, content } = read();
    const now = atOnce();
    untrack(() => {
      // A stranger has no stream to ask for: it is as the server said.
      if (askedOf !== content.id || !promise) {
        askedOf = content.id;
        answered = now;
      }
      if (promise === asked) return;
      asked = promise;
      if (!promise) return;
      answered.loading = true;
      void promise.then((answer) => {
        if (asked !== promise) return;
        answered = { ...NOTHING_YET, ...answer, loading: false };
      });
    });
  });

  // ── Their plan, and what the plans are ──
  const subscription = useSubscriptionContext(() => ({
    subscriptionContext: read().subscriptionContext,
    organizationId: read().content.organizationId,
    enableSubscriptions: read().enableSubscriptions ?? true,
    isTierGated: read().content.isTierGated,
    includedInTierIds: read().content.includedInTierIds,
  }));
  const plans = $derived<PiecePlans>({
    tiers: subscription.tiers,
    status: subscription.tiersStatus,
    currentPlan: subscription.subCtx.currentPlan,
    currentPeriodEnd: subscription.subCtx.currentPeriodEnd,
    pendingPlan: subscription.subCtx.pendingPlan,
  });
  /**
   * The membership is what opens this piece: a members' piece, their plan
   * covers it, and it is open to them. One bought outright is not the plan's,
   * and only the cards' access read knows that.
   */
  const byMembership = $derived(
    access.hasAccess &&
      subscription.subCtx.requiresSubscription &&
      subscription.subCtx.hasSubscription &&
      subscription.subCtx.subscriptionCoversContent
  );

  // ── The portal it belongs to: the crumb over its name ──
  // Whether there is one is not known until the read lands, and it decides
  // the crumb (the portal, else the topic), so the crumb waits for it.
  let portal = $state<{ title: string; salesHref: string } | null>(null);
  let portalPending = $state(untrack(() => read().parentCourses != null));
  let portalAsked: unknown = null;
  $effect(() => {
    const promise = read().parentCourses ?? null;
    untrack(() => {
      if (promise === portalAsked) return;
      portalAsked = promise;
      portal = null;
      portalPending = promise !== null;
      void promise?.then((links) => {
        if (portalAsked !== promise) return;
        const course = links?.courses[0];
        portal = course
          ? {
              title: course.title,
              salesHref: buildJourneyUrl(page.url, course),
            }
          : null;
        portalPending = false;
      });
    });
  });

  // ── Who made it: the row's name at once, their face and line once read ──
  let maker = $state<PieceMakerInfo | null>(null);
  let makerAsked: unknown = null;
  $effect(() => {
    const promise = read().maker ?? null;
    untrack(() => {
      if (promise === makerAsked) return;
      makerAsked = promise;
      maker = null;
      void promise?.then((info) => {
        if (makerAsked === promise) maker = info;
      });
    });
  });

  // ── What they hold in this space ──
  let held = $state<ForYouAccess | null>(null);
  let heldAsked: unknown = null;
  $effect(() => {
    const promise = read().cardAccess;
    untrack(() => {
      if (promise === heldAsked) return;
      heldAsked = promise;
      void promise.then((answer) => {
        // The same person on every piece: what is known stays until it is known again.
        if (heldAsked === promise && answer.ok) held = answer.value;
      });
    });
  });

  /**
   * Every portal it is in, with how far they are in theirs and what the
   * others take. A stranger's access is nobody's; theirs, when it could not
   * be read, is said nothing of. Null: one of the reads of portals failed.
   */
  const portals = $derived.by(() => {
    const { parentCourses, yourPortals, cardAccess, accessAndProgress } =
      read();
    return Promise.all([
      parentCourses,
      (yourPortals ?? Promise.resolve([])).catch(() => []),
      cardAccess,
    ])
      .then(([links, yours, theirs]) => {
        if (!links || !yours) return null;
        const signedIn = accessAndProgress !== null;
        return portalRows(
          links.courses,
          yours,
          signedIn ? (theirs.ok ? theirs.value : null) : NOBODY_ACCESS
        );
      })
      .catch(() => null);
  });

  /** More from who made it, with what each takes. */
  const more = $derived(
    Promise.all([read().relatedContent, read().cardAccess]).then(
      ([items, theirs]) => ({ items, access: theirs })
    )
  );

  /** What Save keeps: signed in only, for a stranger has no Saved. */
  const save = $derived.by(() => {
    const { accessAndProgress, content, org } = read();
    return accessAndProgress
      ? savedOf(content, content.organization?.slug ?? org?.slug ?? null)
      : null;
  });

  // ── Back says where it goes ──
  // The place they came from; a link straight here goes to For you. Read from
  // the move that draws this page, so its first frame already says it.
  let cameFrom = $state<string | null>(navigating.from?.url.pathname ?? null);
  afterNavigate(({ from, type }) => {
    if (type !== 'enter') cameFrom = from?.url.pathname ?? null;
  });

  return {
    get access() {
      return access;
    },
    /** What had been taken away is theirs again: ask for its stream. */
    restored() {
      answered.revocationReason = null;
      void invalidate('app:auth');
    },
    get signedIn() {
      return read().accessAndProgress !== null;
    },
    get subscription() {
      return subscription.subCtx;
    },
    get plans() {
      return plans;
    },
    get byMembership() {
      return byMembership;
    },
    get portal() {
      return portal;
    },
    get portalPending() {
      return portalPending;
    },
    /** Name only: the public list carries no email. */
    get makerName() {
      return read().content.creator?.name ?? '';
    },
    get maker() {
      return maker;
    },
    /** What they hold here. Null until it is read, and when it could not be. */
    get held() {
      return held;
    },
    get portals() {
      return portals;
    },
    get more() {
      return more;
    },
    get save() {
      return save;
    },
    /** Something is waiting to play after this one, while this one plays. */
    get upNext() {
      return (
        player.piece?.id === read().content.id &&
        player.started &&
        player.queue.length > 0
      );
    },
    get backLabel() {
      return backWord(cameFrom);
    },
    back() {
      if (cameFrom !== null && player.inApp) history.back();
      else void goto('/');
    },
  };
}

export type OpenedPiece<Item = unknown> = ReturnType<
  typeof createOpenedPiece<Item>
>;
