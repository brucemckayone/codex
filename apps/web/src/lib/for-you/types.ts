/**
 * What For you draws (Org Home epic 5, Codex-4mxee.5). Since part 10.10
 * (Codex-4mxee.10.10) it is built in the browser from the org's sets
 * (`$lib/org-copy/views/for-you` `forYouPageOf`): the page's server load asks the
 * workers nothing for someone inside.
 *
 * The person's own half (5.2) is STREAMED: each part has its own skeleton, so
 * the page's first paint waits for none of them. The org's half (5.3) is
 * drawn at once, from the catalogue the frame awaits for it.
 */

import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type { EnrolledJourneyCard, JourneyCardView } from '$lib/page-builder';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import type { ForYouPick } from './org';
import type { PortalPath } from './portal-path';

/**
 * A portal this person is in, with its path (Your portal's stages and next
 * practice, prototype H's path card). Null with `noPath: 'closed'` when it no
 * longer opens for them: the shelf keeps it after access ends. `'failed'` is
 * on copies kept from when each path was a read of its own.
 */
export type ForYouPortal = EnrolledJourneyCard & {
  /** May they go in now? Absent on an older copy: claim nothing. */
  open?: boolean;
  path: PortalPath | null;
  noPath?: 'failed' | 'closed';
  /**
   * With `open` false: an open payment dispute holds it back, or null when
   * none does. A price or a plan is offered for a closed portal only on null:
   * absent, it is not known.
   */
  disputeHold?: 'purchase_dispute' | 'subscription_dispute' | null;
};

/**
 * One published piece of the org's, as For you draws it: the fields of the
 * public list's row its parts read, no more. Built from the catalogue's
 * pieces (`forYouPieceOf`), which keep each under its own name.
 */
export interface ForYouPiece {
  id: string;
  slug: string | null;
  title: string;
  /** Start here's alone: the catalogue keeps it for that one piece. */
  description: string | null;
  contentType: 'video' | 'audio' | 'written';
  thumbnailUrl: string | null;
  mediaItem: {
    durationSeconds: number | null;
    thumbnailUrl: string | null;
  } | null;
  readingSeconds: number | null;
  publishedAt: string | null;
  featured: boolean;
  organization: { slug: string } | null;
  creator: { id: string; name: string | null };
  isFree: boolean | null;
  isPurchasable: boolean | null;
  priceCents: number | null;
  isTierGated: boolean | null;
  isFollowerGated: boolean | null;
  isTeamOnly: boolean | null;
  includedInTierIds: readonly string[] | null;
}

/**
 * A streamed read's answer. A failed read is NOT an empty one: its part keeps
 * its box and stays quiet, and never reads as "nothing here" (Codex-h2crk:
 * a rejected read rendered the empty state).
 */
export type ForYouRead<T> = { ok: true; value: T } | { ok: false };

/** A year's saving on a membership, from its two prices (pence, GBP). */
export interface YearSaving {
  /** Whole percent saved by paying for a year at once. */
  percent: number;
  /** The annual price. */
  yearCents: number;
  /** Twelve months at the monthly price. */
  twelveMonthsCents: number;
}

/**
 * Where this person stands with the org: the welcome's one or two lines.
 * - member: an active membership (a subscription that grants access).
 * - team: on the org's team, with no membership of their own.
 * - other: follows, or bought, and can be offered a membership.
 */
export type ForYouStanding =
  | {
      kind: 'member';
      tierName: string;
      /** ISO: the end of the paid period (renews, or ends, then). */
      periodEnd: string | null;
      /** Cancelled: it ends at `periodEnd` and will not renew. */
      ending: boolean;
      /**
       * A payment did not go through (`past_due`, still open while Stripe
       * tries again): "a payment is due", and no Switch to yearly
       * (Codex-4mxee.10.7, home-you U2).
       */
      due: boolean;
      /** Paid by the year already: no saving to offer. */
      yearly: boolean;
      saving: YearSaving | null;
    }
  | { kind: 'team' }
  | {
      kind: 'other';
      following: boolean;
      /** The cheapest plan on sale, or null when there is none. */
      offer: {
        tierName: string;
        monthlyCents: number;
        saving: YearSaving | null;
      } | null;
    };

/**
 * What opens the cards for this person (Codex-4mxee.5.4): the team sees
 * everything; a member, what their plan covers; a follower, follower-gated
 * pieces; anyone, what they bought. Read for the labels only.
 */
export interface ForYouAccess {
  team: boolean;
  /** The plan of an access-granting membership, or null. */
  tierId: string | null;
  following: boolean;
  /** What they bought: the pieces' content ids and the portals' course ids. */
  bought: string[];
  /**
   * The pieces their portals open to them (content ids), of those a card
   * would ask something for. Absent on a copy kept from before it was read.
   */
  inPortals?: string[];
}

/** Continue: what this person is part-way through here, and how many. */
export interface ForYouContinue {
  items: ContinueWatchingItem[];
  /** Everything in progress here (the rail shows the newest of them). */
  total: number;
}

/** New since you were last here: what came in, from when, how many. */
export interface ForYouNewSince {
  /** ISO: the start of "since". */
  from: string;
  /** No earlier visit to count from: it reads "this week". */
  first: boolean;
  items: ForYouPiece[];
  total: number;
}

export interface ForYouData {
  /** The person's own half, streamed (Codex-4mxee.5.2). */
  yours: {
    standing: Promise<ForYouRead<ForYouStanding>>;
    continue: Promise<ForYouRead<ForYouContinue>>;
    portals: Promise<ForYouRead<ForYouPortal[]>>;
    newSince: Promise<ForYouRead<ForYouNewSince>>;
    /** What opens the cards, for their labels (Codex-4mxee.5.4). */
    access: Promise<ForYouRead<ForYouAccess>>;
  };
  /** With nothing started: the one piece Start here offers, or null. */
  startPick: ForYouPiece | null;
  /** ISO: the load's time, so the page's words read the same server-side and here. */
  now: string;
  /**
   * The org's half ("From <org>"), awaited except its topics
   * (Codex-4mxee.5.3). Not `org`: the load spreads this beside the layout's
   * `org`, which a field of that name would overwrite.
   */
  fromOrg: {
    picks: ForYouPick[];
    /** The picks are the same as on an earlier day: Picked goes to the foot. */
    pickedAtFoot: boolean;
    /** The newest pieces, less the picks, for Also in the library. */
    newest: ForYouPiece[];
    /** The org's published portals, for Portals to start. */
    portals: JourneyCardView[];
    /** The portals read stopped at its limit: there may be more. */
    portalsAtCap: boolean;
    /**
     * What of the org's could not be read. Its list above is empty then, and
     * that is not the same as the org having none: a page says so.
     */
    unread: { pieces: boolean; portals: boolean };
    topics: Promise<ForYouRead<TopicItem[]>>;
  };
}
