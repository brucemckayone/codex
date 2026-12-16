/**
 * What For you's load hands the page (Org Home epic 5, Codex-4mxee.5). Shared
 * by `$lib/server/for-you` (which reads it) and the For you components (which
 * draw it), so it lives outside `$lib/server`.
 *
 * The person's own half (5.2) is STREAMED: each part has its own skeleton, so
 * the page's first paint waits for none of them. The org's half (5.3) is
 * awaited, as today's landing awaits its catalogue.
 */

import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type { EnrolledJourneyCard, JourneyCardView } from '$lib/page-builder';
import type { getPublicContent } from '$lib/remote/content.remote';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import type { ForYouPick } from './org';
import type { PortalPath } from './portal-path';

/**
 * A portal this person is in, with its path when it was read (Your portal's
 * stages and next practice, prototype H's path card); null past the first
 * few, or when that portal's read failed.
 */
export type ForYouPortal = EnrolledJourneyCard & { path: PortalPath | null };

/** One published piece of the org's, as its public list reads it. */
export type ForYouPiece = NonNullable<
  Awaited<ReturnType<typeof getPublicContent>>
>['items'][number];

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
      offer: { monthlyCents: number; saving: YearSaving | null } | null;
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
    topics: Promise<ForYouRead<TopicItem[]>>;
  };
}
