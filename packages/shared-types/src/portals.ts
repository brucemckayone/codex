/**
 * The portal maker: one portal as its creator is writing it, and what the
 * studio and the workers say to each other about it.
 *
 * Written once, here, for both sides. The checks a worker runs on what it is
 * sent are `@codex/validation`'s `schemas/portals.ts`.
 *
 * `:portalId` is the portal's own id in every request: its course's. A page
 * that shares another page's course, or has none, goes by the PAGE's id, and
 * becomes a course with that same id at its first save, so no id ever changes.
 */
import type {
  PageSection,
  PageSeo,
  PracticeContentType,
  SectionDesign,
} from './journeys';

// ── The document ─────────────────────────────────────────────────────────────

/**
 * A stored picture. Its KEY, never only an address: the clean-up of pictures
 * finds the ones in use by looking for their keys in the document. The size is
 * null for a picture kept before sizes were.
 */
export interface PortalPicture {
  key: string;
  w: number | null;
  h: number | null;
}

/**
 * What a page asks for that no other page does. A film is a media item's id,
 * as a string; which kind a field holds is said by the list of pages.
 */
export type PortalChoice =
  | string
  | boolean
  | string[]
  | PortalPicture
  | { title: string; line: string }[]
  | null;

/** The parts any page may leave out, with their words kept. */
export type PortalPart = 'why' | 'guide' | 'voices' | 'faq';

export interface PortalDocStage {
  /** Made by the maker, a uuid. It never changes: people's places hang on it. */
  id: string;
  name: string;
  gloss: string;
  about: string;
  picture: PortalPicture | null;
  practices: {
    /** The piece, by its content id. */
    content: string;
    /** 30 seconds of it for anybody, before they buy. */
    tryIt: boolean;
  }[];
}

/** Pence. The yearly price stands or falls with the monthly one. */
export interface PortalDocPrice {
  once: number | null;
  monthly: number | null;
  yearly: number | null;
  /** The memberships that open it, by tier id. */
  memberships: string[];
}

/**
 * Words the old page had that the new one has no place for. For the creator
 * only: no visitor is ever sent them. In the old page's order.
 */
export interface PortalOldWords {
  /**
   * The kind of part they stood in: 'benefits', 'text'. Or 'button', for what
   * was on a button or beside one in any part: no visitor is shown those today.
   */
  part: string;
  /** Whether they are the creator's own title over that part. */
  title: boolean;
  text: string;
}

/**
 * A creator's own words for the ways to pay, on the page and at the checkout.
 * An empty one, or a way that isn't here, means that ours is said. One that is
 * switched off, or a membership that is gone, keeps its words and shows nobody.
 */
export interface PortalPayWords {
  /**
   * By the checkout's own id for a way: `purchase`, `subscription-monthly`,
   * `subscription-annual`, or `tier:` and a membership's id.
   */
  ways: Record<string, { name: string; line: string; points: string[] }>;
  /** The one marked as the best, by the same id. Null leaves it to us. */
  best: string | null;
  /** Beside the price, at the checkout. */
  note: string;
}

/**
 * One portal, whole. The draft holds it, and what is live is given in the same
 * shape, so the maker compares the two without knowing how either is stored.
 */
export interface PortalDoc {
  /** The only thing a new one has. */
  title: string;
  /** Under its name, and on every card. */
  line: string;
  /**
   * Who it is for. It may hold a line break: the first line is said large, and
   * the rest follows small.
   */
  forYou: string;
  after: string[];
  needs: string;
  guide: {
    name: string;
    role: string;
    words: string;
    picture: PortalPicture | null;
  };
  voices: { text: string; by: string }[];
  faq: { question: string; answer: string }[];
  /** Left off the page, their words kept. */
  off: PortalPart[];
  /** Which page draws it; null is the space's first. */
  page: string | null;
  /** By page, then by the page's own field. Kept when the page changes. */
  choices: Record<string, Record<string, PortalChoice>>;
  /** `drawn` says which inks its two drawings were made in, or null. */
  cover: (PortalPicture & { drawn: string | null }) | null;
  /**
   * An old page's own picture for its first screen, which today's page shows in
   * place of the cover. Not null: its creator hasn't chosen between the two yet,
   * and nothing changes until they do. A new portal never has one.
   */
  firstPicture: PortalPicture | null;
  /** The film it opens with, a media item's id. */
  film: string | null;
  /** What a search engine shows of it. */
  searchWords: { title: string; line: string };
  stages: PortalDocStage[];
  price: PortalDocPrice;
  payWords: PortalPayWords;
  /**
   * Our own starter sentences that the creator never replaced, as they stand.
   * A box is ours only while it says exactly one of them, so the mark goes at
   * the first letter somebody changes. `forYou` is compared in its two parts.
   */
  ours: string[];
  oldWords: PortalOldWords[];
}

// ── As a published portal keeps it ───────────────────────────────────────────

/** A published portal's words, in one column on its course. */
export interface PortalWords
  extends Pick<
    PortalDoc,
    | 'line'
    | 'forYou'
    | 'after'
    | 'needs'
    | 'voices'
    | 'faq'
    | 'off'
    | 'payWords'
    | 'ours'
  > {
  guide: Omit<PortalDoc['guide'], 'picture'>;
}

/** The size of each of its pictures, by key: [width, height]. */
export type PortalPictureSizes = Record<string, [number, number]>;

// ── What stands in the way of a publish ──────────────────────────────────────

/**
 * What a portal still needs. `page:<field>` is something its page can't do
 * without; `gone:<id>` a piece or film it names that was deleted, or that isn't
 * this space's. `left:<id>` a piece whose own creator isn't on the space's team
 * any more, and that this portal doesn't have on offer already: whoever buys it
 * would pay somebody else for it.
 *
 * `plan`: its monthly or yearly price is another than the one it was sold for
 * last, and somebody pays that; or no such price can be set at all
 * ({@link OpenPortal.plansReady}). `plan_checkout`: the same, and somebody is at
 * the checkout with the old one right now. Only a publish can say that one.
 * `payouts_space`: the space's owner can't be paid their part of it.
 *
 * `maker_left`: whoever made it isn't on this space's team any more, and its
 * sales would be paid to them. No step of the maker puts that right.
 */
export type PortalNeed =
  | 'maker_left'
  | 'name'
  | 'practice'
  | 'way_in'
  | 'price'
  | 'plan'
  | 'plan_checkout'
  | 'payouts'
  | 'payouts_space'
  | `page:${string}`
  | `gone:${string}`
  | `left:${string}`;

// ── Answers ──────────────────────────────────────────────────────────────────

/**
 * On sale; never yet; or not any more, whichever way it was taken off, and
 * still open to those inside.
 */
export type PortalState = 'live' | 'draft' | 'off';

/** 1. A row of the list. */
export interface PortalRow {
  id: string;
  slug: string;
  title: string;
  line: string;
  /** Its cover's address. */
  cover: string | null;
  state: PortalState;
  /** Its address answers a visitor: on sale, or taken off sale by the maker. */
  pageUp: boolean;
  onFront: boolean;
  /** One a stage, in order; null where a length isn't known. */
  minutes: (number | null)[];
  practices: number;
  inside: number;
  /** How many changes wait for a publish. */
  changes: number;
  /** Never `page:<field>` while it is still on its old page. */
  needs: PortalNeed[];
  /** ISO 8601. */
  changedAt: string;
}

/** 2. What each portal earned in the time asked about. */
export interface PortalEarnings {
  id: string;
  pence: number;
  payments: number;
  /** How many people pay for it by the month now. */
  monthly: number;
}

/** 3. */
export interface PortalMade {
  id: string;
  slug: string;
  rev: number;
}

/** A piece that the document names. */
export interface PortalPieceNamed {
  title: string;
  kind: PracticeContentType;
  minutes: number | null;
  /** Its picture's address. */
  picture: string | null;
  published: boolean;
  /** Free, and in the library only until this portal holds it. */
  leavesLibrary: boolean;
  /**
   * Published, and opened by portals alone: with no gate of its own, nobody
   * outside one can open it until its creator chooses who can.
   */
  portalsOnly: boolean;
  /** Deleted since. */
  gone: boolean;
  /**
   * Its creator isn't on the space's team any more and this portal doesn't have
   * it on offer, so it can't be put in (`left:<id>`).
   */
  left: boolean;
}

/** A film that the document names. */
export interface PortalFilmNamed {
  title: string;
  minutes: number | null;
  /** Deleted since. */
  gone: boolean;
}

/** What the platform keeps of a sale of this portal, as it is in force now. */
export interface PortalFee {
  /** In basis points: 1000 is 10%. */
  percent: number;
  /** Pence: never less than this. */
  least: number;
}

/** People who can open the portal now, each counted once, by how. */
export interface PortalInside {
  bought: number;
  given: number;
  monthly: number;
  /** Members whose membership opens it, and who have gone in. */
  members: number;
}

/**
 * Everybody who pays for this portal itself, by how often: while there are any,
 * that price can be taken away and put back, and not made another. Not a part of {@link PortalInside}: somebody whose
 * payment is late or paused pays and may not be able to go in, and somebody who
 * bought it as well counts there as having bought it.
 */
export interface PortalPayers {
  monthly: number;
  yearly: number;
}

export interface PortalMembership {
  id: string;
  name: string;
  /** Pence. */
  monthly: number;
  yearly: number;
  /**
   * Kept for those who pay for it, and sold to nobody new: so it is no way in,
   * and its tick stays.
   */
  hidden: boolean;
}

/** 4. The editor, opened. Also what 6 and 7 answer. */
export interface OpenPortal {
  id: string;
  state: PortalState;
  slug: string;
  /** As {@link PortalRow.pageUp}. */
  pageUp: boolean;
  /** Shown on the space's landing page. */
  onFront: boolean;
  /** What the next save has to send back; 0 when nothing was ever saved. */
  rev: number;
  /**
   * A mark of the portal as it is without its draft, for a publish to send
   * back. Any change to that makes another one, wherever it was made.
   */
  liveRev: string;
  /** Null when nothing waits. */
  draft: PortalDoc | null;
  /** Null when it was never live. */
  live: PortalDoc | null;
  /** Each picture's address, by its key. */
  pictures: Record<string, string>;
  /** Each piece either document names, by its content id. */
  pieces: Record<string, PortalPieceNamed>;
  /** Each film either document names, by its media id. */
  films: Record<string, PortalFilmNamed>;
  inside: PortalInside;
  payers: PortalPayers;
  /** The space's memberships, the cheapest first. */
  memberships: PortalMembership[];
  /** Whether whoever made it is on the space's team still. */
  makerIsHere: boolean;
  /** Whether whoever made it can be paid; whose that is, is `payoutsOf`. */
  payoutsReady: boolean;
  /** Its maker's, and anybody who runs the space can be the one who opens it. */
  payoutsOf: { you: true } | { you: false; name: string | null };
  /**
   * Whether a publish can set a monthly and a yearly price at all. Where it
   * can't, one that would change them is refused (`plan`). A one-off price
   * always goes.
   */
  plansReady: boolean;
  /**
   * What it was sold for last by the month and the year, in pence, while it is
   * sold for neither now. Null while it is, and when it never was.
   */
  lastPlan: { monthly: number; yearly: number } | null;
  /**
   * Whether the space's owner can be paid their part of a monthly or a yearly
   * price. True as well when that is whoever made the portal: `payoutsReady`
   * says it then.
   */
  spacePayoutsReady: boolean;
  /** Who that owner is. No name either where a space has no owner. */
  spacePayoutsOf: OpenPortal['payoutsOf'];
  /** Null when it could not be read: then nothing is said of what comes in. */
  fee: PortalFee | null;
  /** `oldPage` until its first publish from the maker. */
  from: 'maker' | 'oldPage';
  /**
   * The kinds of part a visitor sees on the old page, in the creator's own
   * order; null when it isn't on its old page any more.
   */
  oldParts: string[] | null;
  /**
   * What its cards, and the portal inside, say of it now, where its first publish
   * changes that to the document's line; null when it doesn't, or nobody has
   * seen it, and once it isn't on its old page any more.
   */
  oldLine: string | null;
}

/**
 * 4, as the worker answers it to the web's own server, which makes
 * {@link OpenPortal} of it: the rules for reading an old page are there, with
 * the pages that draw one.
 */
export interface StoredPortal extends Omit<OpenPortal, 'oldParts' | 'oldLine'> {
  /** What it is still drawn from; null once it was published from the maker. */
  oldPage: OldPortalPage | null;
}

/** A portal as today's builder keeps it: a page, and what its course holds. */
export interface OldPortalPage {
  /**
   * Visitors can read it now, or could once, and it is still what a draft
   * thrown away goes back to. Not so for a second page that became a portal of
   * its own since: what it sold stayed with the first.
   */
  wasPublic: boolean;
  title: string;
  sections: PageSection[];
  design: SectionDesign | null;
  seo: PageSeo | null;
  kicker: string | null;
  lede: string | null;
  guide: {
    name: string;
    bio: string | null;
    quote: string | null;
    picture: PortalPicture | null;
  };
  voices: { quote: string; name: string; context: string | null }[];
  cover: PortalDoc['cover'];
  /** As in the document. */
  firstPicture: PortalPicture | null;
  /** The film it opens with, the clip it plays when there is none, and the reel's, by media id. */
  intro: string | null;
  clip: string | null;
  reel: string | null;
  stages: PortalDocStage[];
  price: PortalDocPrice;
}

/** 5. */
export interface PortalDraftSaved {
  rev: number;
  /**
   * There when this save itself changed what {@link OpenPortal.liveRev} marks:
   * the first one of a second page, which becomes a portal of its own.
   */
  liveRev?: string;
  /** ISO 8601. */
  savedAt: string;
}

/** 5, 6 and 7 when `rev` is not the newest: who changed it, how, and when. */
export interface PortalChangedElsewhere {
  rev: number;
  did: 'saved' | 'published' | 'discarded';
  /** Null when that account is gone. */
  by: string | null;
  at: string;
}

/** 7. Live. */
export interface PublishedPortal extends OpenPortal {
  notice: PortalNotice | null;
}

/**
 * 7, as the worker answers it to the web's own server, which opens the portal
 * after it: whoever publishes knows nothing of how one is shown.
 */
export interface PortalWentLive {
  /** Null: a price that somebody pays can't be made another from the maker. */
  notice: PortalNotice | null;
}

/**
 * The people a publish has to tell of a new monthly or yearly price, higher or
 * lower. Each pays it from their first renewal that is 30 days or more after
 * their own email, so `from` is the first day anybody can.
 */
export interface PortalNotice {
  people: number;
  /** ISO 8601. */
  from: string;
}

/** 8. */
export interface PortalSale {
  state: PortalState;
  pageUp: boolean;
  /** {@link OpenPortal.liveRev} from now on. */
  liveRev: string;
}

/** 9. */
export interface PortalOnFront {
  onFront: boolean;
}

/** 12, refused: who would lose it. */
export interface PortalInUse {
  inside: PortalInside;
  payers: PortalPayers;
  /** Somebody is paying for it at this moment. */
  checkout: boolean;
}

/**
 * A portal published from the maker, as its visitors' page is given it: without
 * its old words, a part that was left off, or an answer of a page that isn't
 * used. `off` still says which parts are left off, for they are empty. Its path, its price and its films
 * come with the page's own reads, which say what a visitor may know of them.
 */
export interface VisitorPortal {
  doc: Omit<PortalDoc, 'oldWords' | 'stages' | 'price' | 'film'>;
  /** Each picture's address, by its key. */
  pictures: Record<string, string>;
}

/** 10. */
export interface PortalPictureKept extends PortalPicture {
  address: string;
}

/** 11. */
export interface PortalPeople extends PortalInside {
  /** All of them. */
  inside: number;
  /** Did something in it in the time asked about. */
  active: number;
  finished: number;
  /** How many have come as far as each stage, in the path's order. */
  reached: { stageId: string; people: number }[];
  /** Pence, in the time asked about. */
  earned: number;
}

/** The chooser: a piece of the space, and the portals that hold it. */
export interface PortalPiece {
  id: string;
  title: string;
  kind: PracticeContentType;
  minutes: number | null;
  picture: string | null;
  published: boolean;
  /** No gate of its own, so a portal that holds it closes it to all others. */
  free: boolean;
  /** As {@link PortalPieceNamed.portalsOnly}. */
  portalsOnly: boolean;
  inPortals: { id: string; title: string }[];
}
