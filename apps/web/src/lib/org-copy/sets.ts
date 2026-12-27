/**
 * The org's sets, as the browser keeps them (Org Home part 10.9,
 * Codex-4mxee.10.9; the owner's design, perf/design.html, 2026-12-16).
 *
 * The frame (the org layout's server load) brings two sets on arrival, and
 * the browser keeps them (`./org-copy.svelte`):
 * - THE CATALOGUE, the same for everyone: each kind's published pieces,
 *   newest first, up to the kind view's cap, and the org's topics. The
 *   design's other three parts (portals, people, plans) move over with the
 *   places that draw them (parts 10.10 and 10.11); the plans already ride in
 *   the frame.
 * - YOUR STANDING HERE, this person's: what opens the cards (following, the
 *   plan of a membership, being on the team, what they bought).
 *
 * A place drawn from them asks the server nothing on a move. The server
 * still decides access when a piece is played or bought: these only word and
 * filter the cards.
 *
 * Shared by the server (which reads them) and the browser (which keeps them),
 * so nothing here reads a request, storage or a store.
 */
import type { TopicItem } from '$lib/components/topic/topic-card.types';
import type {
  ForYouAccess,
  ForYouPortal,
  ForYouRead,
} from '$lib/for-you/types';
import type { EnrolledCourseSummary } from '$lib/journeys/types';
import type { Piece, PieceType } from '$lib/kinds/filters';
import {
  isKindRoute,
  KIND_ROUTE_LIST,
  KIND_ROUTES,
  type KindRoute,
} from '$lib/kinds/view';
import type { TopicPerson, TopicPortal } from '$lib/topics/page';
import type { SubscriptionTier } from '$lib/types';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';

/** One kind's pieces, as read. A failed read is never "nothing here". */
export type PiecesRead =
  | { ok: true; pieces: Piece[]; total: number; capped: boolean }
  | { ok: false };

/**
 * How many of the org's portals the catalogue reads: far past any org's
 * today. The Portals page shows them all; For you and a topic's page the
 * first 24, as their own reads did.
 */
export const PORTALS_PAGE_LIMIT = 48;

/** One of the org's people, as a topic's page draws a maker. */
export type OrgPerson = TopicPerson;

/**
 * The catalogue: every kind's pieces and the org's topics (part 10.9), and
 * since part 10.10 its portals, its people, its plans and whether its logo
 * serves as its app's icon.
 *
 * EVERY PART IS OPTIONAL: the frame brings the parts a place draws and
 * streams the others (`./places`), so a set may be held in part. A part that
 * is ABSENT was not read yet; a part that FAILED is `{ ok: false }`. A place
 * waits for an absent part it draws (`ensureDrawn`), and never reads one as
 * none.
 */
export interface OrgCatalogue {
  kinds?: Record<PieceType, PiecesRead>;
  topics?: ForYouRead<TopicItem[]>;
  /** The org's published portals, the wire's order (each carries its topics). */
  portals?: ForYouRead<TopicPortal[]>;
  /**
   * How many of the org's first portals (a topic's page reads 24) each topic
   * has, by its slug: a topic's first page draws Go deeper's box and its
   * facts' count from these, and its portals stream (the owner, 2026-12-17:
   * its frame data stays at 24 kB). Failed when the portals' read failed.
   */
  portalCounts?: ForYouRead<Record<string, number>>;
  people?: ForYouRead<OrgPerson[]>;
  plans?: ForYouRead<SubscriptionTier[]>;
  /** Its logo serves as its app's icon (You's install row). */
  appIcon?: boolean;
  /**
   * For you's Start here (part 10.10): the one piece it offers and its
   * description, the one field For you draws that a piece does not keep.
   * Null when no piece is open to everyone.
   */
  startHere?: { id: string; description: string | null } | null;
}

/** A membership, as the welcome and You word it. */
export interface OrgMembership {
  tierId: string;
  tierName: string;
  status: string;
  billingInterval: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  /**
   * It does not simply renew: a payment for it is in dispute, or a move to
   * another plan or to the month waits. Absent on a copy kept from before.
   */
  unsettled?: boolean;
  priceMonthly: number;
  priceAnnual: number | null;
}

/**
 * Your standing here: what opens the cards (part 10.9), and since part
 * 10.10 the membership behind `tierId`, for the welcome and You. Absent on a
 * copy kept by 10.9.
 */
export interface OrgStanding extends ForYouAccess {
  membership?: OrgMembership | null;
}

/** A piece under way, with its topics (a topic's Carry on filters by them). */
export type UnderWay = ContinueWatchingItem & { topics: string[] };

/**
 * Your activity here (part 10.10), this person's: what is under way, the
 * portals you are in (each with its path, for the first few), where "since"
 * starts (the visit, recorded once per arrival), and your portals as the
 * library lists them. Each part fails alone, and each is optional as the
 * catalogue's are: absent is not read yet, never none.
 */
export interface OrgActivity {
  /** Every piece under way in the library's pool, newest played first. */
  underWay?: ForYouRead<{ items: UnderWay[]; total: number }>;
  /**
   * Each topic's first pieces under way (a topic's page reads two), by id,
   * by its slug: a topic's first page draws its Carry on box from these and
   * leaves them out of the parts below it, and the rows stream (the owner,
   * 2026-12-17: "Stream it too", its frame data stays at 24 kB for a member
   * too). Failed when the under-way read failed.
   */
  underWayIds?: ForYouRead<Record<string, string[]>>;
  yours?: ForYouRead<ForYouPortal[]>;
  since?: ForYouRead<{ from: string; first: boolean }>;
  courses?: ForYouRead<EnrolledCourseSummary[]>;
}

/** What the frame brings, and what the browser keeps of it. */
export interface OrgSets {
  orgId: string;
  /** When the server read them (ms since 1970): a newer copy is never replaced by an older one. */
  at: number;
  catalogue: OrgCatalogue;
  standing: ForYouRead<OrgStanding>;
  /** Part 10.10's: absent on a copy kept before it, and for the kind views' first page. */
  activity?: OrgActivity;
}

/** The sets a refresh can ask for alone. */
export type OrgSetName = 'catalogue' | 'standing' | 'activity';

/** Some of the sets, as one read or the frame brings them: a set may be brought in part. */
export type SomeSets = Pick<OrgSets, 'orgId' | 'at'> &
  Partial<Pick<OrgSets, 'catalogue' | 'standing' | 'activity'>>;

/** What Watch, Listen or Read draws: one kind of the catalogue, worded by your standing. */
export interface KindViewData {
  kind: KindRoute;
  type: PieceType;
  read: PiecesRead;
  topics: TopicItem[];
  access: ForYouRead<ForYouAccess>;
}

const FAILED: ForYouRead<never> = { ok: false };

/**
 * One kind view, from the sets. With no sets at all (their first read
 * failed and there is no copy) the view keeps its box and says it could not
 * be read, as a failed server read did.
 */
export function kindViewOf(
  sets: Partial<Pick<OrgSets, 'catalogue' | 'standing'>> | null,
  kind: KindRoute,
  following?: boolean
): KindViewData {
  const type = KIND_ROUTES[kind];
  const read: PiecesRead = sets?.catalogue?.kinds?.[type] ?? { ok: false };
  const topics = sets?.catalogue?.topics;
  const standing = sets?.standing ?? FAILED;
  return {
    kind,
    type,
    read,
    // Without the topics the kind is still drawn, as one grid.
    topics: topics?.ok ? topics.value : [],
    // A follow pressed since the sets were read words the cards at once.
    access:
      standing.ok && following !== undefined
        ? { ok: true, value: { ...standing.value, following } }
        : standing,
  };
}

/** The kind you were last in, so Browse opens it again: host-only, per org, read by both sides. */
export const LAST_KIND_COOKIE = 'codex-last-kind';
/** The cookie the kind view's server load wrote before part 10.9 (httpOnly, so the page cannot rewrite it). */
export const OLD_LAST_KIND_COOKIE = 'codex-kind';
const LAST_KIND_MAX_AGE = 60 * 60 * 24 * 365;

/** The cookie as the page writes it, on a visit to a kind. */
export function lastKindCookie(kind: KindRoute, secure: boolean): string {
  return `${LAST_KIND_COOKIE}=${kind}; Path=/; Max-Age=${LAST_KIND_MAX_AGE}; SameSite=Lax${secure ? '; Secure' : ''}`;
}

/**
 * The last kind, from a cookie reader (the server's `cookies.get`, or
 * `cookieIn(document.cookie)` in the browser), the newer cookie first.
 */
export function lastKindOf(
  get: (name: string) => string | undefined
): KindRoute | undefined {
  const kind = get(LAST_KIND_COOKIE) ?? get(OLD_LAST_KIND_COOKIE);
  return isKindRoute(kind) ? kind : undefined;
}

/** A reader over one `Cookie` header or `document.cookie` string. */
export const cookieIn =
  (header: string) =>
  (name: string): string | undefined =>
    header
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${name}=`))
      ?.slice(name.length + 1);

/**
 * Where Browse opens: the kind you were last in while it has pieces, else the
 * first kind that has any (as kit/app.js), else Watch. A kind whose read
 * failed counts as having pieces: its own page then says it could not read.
 */
export function browsePath(
  lastKind: string | undefined,
  catalogue: OrgCatalogue | null | undefined
): `/${KindRoute}` {
  const has = (route: KindRoute) => {
    const read = catalogue?.kinds?.[KIND_ROUTES[route]];
    return !read || !read.ok || read.total > 0;
  };
  if (isKindRoute(lastKind) && has(lastKind)) return `/${lastKind}`;
  return `/${KIND_ROUTE_LIST.find(has) ?? 'watch'}`;
}
