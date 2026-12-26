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
import type { PracticeContentType } from './journeys';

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
  /** The kind of part they stood in: 'benefits', 'text'. */
  part: string;
  /** Whether they are the creator's own title over that part. */
  title: boolean;
  text: string;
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
  /** The film it opens with, a media item's id. */
  film: string | null;
  /** What a search engine shows of it. */
  searchWords: { title: string; line: string };
  stages: PortalDocStage[];
  price: PortalDocPrice;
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
    'line' | 'forYou' | 'after' | 'needs' | 'voices' | 'faq' | 'off' | 'ours'
  > {
  guide: Omit<PortalDoc['guide'], 'picture'>;
}

/** The size of each of its pictures, by key: [width, height]. */
export type PortalPictureSizes = Record<string, [number, number]>;

// ── What stands in the way of a publish ──────────────────────────────────────

/**
 * What a portal still needs. `page:<field>` is something its page can't do
 * without; `gone:<id>` a piece or film it names that was deleted.
 */
export type PortalNeed =
  | 'name'
  | 'practice'
  | 'way_in'
  | 'price'
  | 'payouts'
  | `page:${string}`
  | `gone:${string}`;

// ── Answers ──────────────────────────────────────────────────────────────────

/** On sale; not yet; or not any more, and still open to those inside. */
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
  /**
   * Its address answers a visitor. Taken off sale it still does; unpublished in
   * the old studio it doesn't, and both are `off`.
   */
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
  /** Deleted since. */
  gone: boolean;
}

/** People who can open the portal now, each counted once, by how. */
export interface PortalInside {
  bought: number;
  given: number;
  monthly: number;
  /** Members whose membership opens it, and who have gone in. */
  members: number;
}

export interface PortalMembership {
  id: string;
  name: string;
  /** Pence. */
  monthly: number;
  yearly: number;
  /**
   * Not sold any more, and kept for those who pay for it: nobody new gets in by
   * it, and nobody who is in may lose the portal by it.
   */
  hidden: boolean;
}

/**
 * What the platform keeps of a sale in this space, as it is today: the larger
 * of the two. The card fee comes out of it. The rest is the space's, however it
 * is shared there.
 */
export interface PortalFee {
  /** In basis points: 1000 is 10%. */
  percent: number;
  /** Pence. */
  least: number;
}

/** 4. The editor, opened. Also what 6 and 7 answer. */
export interface OpenPortal {
  id: string;
  state: PortalState;
  /** As in `PortalRow`. */
  pageUp: boolean;
  slug: string;
  /** Shown on the space's landing page. */
  onFront: boolean;
  /** What the next save has to send back; 0 when nothing was ever saved. */
  rev: number;
  /** Null when nothing waits. */
  draft: PortalDoc | null;
  /** Null when it was never live. */
  live: PortalDoc | null;
  /** Each picture's address, by its key. */
  pictures: Record<string, string>;
  /** Each piece either document names, by its content id. */
  pieces: Record<string, PortalPieceNamed>;
  inside: PortalInside;
  /** The space's memberships, the cheapest first, the hidden ones too. */
  memberships: PortalMembership[];
  payoutsReady: boolean;
  /** Null when it could not be read: then nothing is said of what comes in. */
  fee: PortalFee | null;
  /** `oldPage` until its first publish from the maker. */
  from: 'maker' | 'oldPage';
  /**
   * The kinds of part a visitor sees on the old page, in the creator's own
   * order; null when it isn't on its old page any more.
   */
  oldParts: string[] | null;
}

/** 5. */
export interface PortalDraftSaved {
  rev: number;
  /** ISO 8601. */
  savedAt: string;
}

/** 5, 6 and 7 when `rev` is not the newest: who changed it, and when. */
export interface PortalChangedElsewhere {
  rev: number;
  /** Null when that account is gone. */
  by: string | null;
  at: string;
}

/** 7. Live. */
export interface PublishedPortal extends OpenPortal {
  /** People told of a new monthly price, and the day it begins for them. */
  notice: { people: number; from: string } | null;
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
  free: boolean;
  inPortals: { id: string; title: string }[];
}
