/**
 * What the inside of a portal reads beyond its path (Codex-4mxee.11.1): the
 * shapes the server's reads answer (`$lib/server/journeys/inside-reads`) and
 * the page draws. Universal, so the page can name them.
 */

import type { CoverEngraving } from '@codex/shared-types';

/** A read's answer: a failed read keeps its box and says so, never a rejection. */
export type InsideRead<T> = { ok: true; value: T } | { ok: false };

/** One practice's own part, as the inside draws it. */
export interface InsidePracticePart {
  contentId: string;
  /** Signed HLS: a film or recording you may view; null otherwise. */
  streamingUrl: string | null;
  waveformUrl: string | null;
  /** A reading's text, rendered and sanitised on the server. */
  bodyHtml: string | null;
  /** A reading's text that did not render: the page says it did not load. */
  bodyUnavailable: boolean;
  /**
   * On the path, and it does not open: it is for the team and you are not in
   * it, or its film is not ready to play yet. No text and no stream, and it can
   * still be ticked. Absent from an older worker.
   */
  shut?: 'team' | 'notReady' | null;
  /** The piece's description in plain words, as its own page has it; null when it has none. */
  description?: string | null;
  /** The space's topics it is in, in their order. */
  topics?: { name: string; slug: string }[];
  /** Where you were in it, in seconds. */
  initialProgressSeconds: number;
  /** How often you started it again; absent from an older worker. */
  restarts?: number;
}

/** Another portal you are in, for the home's "Your other portals". */
export interface OtherPortal {
  slug: string;
  title: string;
  done: number;
  total: number;
  status: 'not-started' | 'in-progress' | 'completed';
}

/** What the page says about the portal beyond its path. */
export interface InsideAbout {
  guide: string | null;
  /** The few words over its title, as its card has them. */
  kicker?: string | null;
  cover: string | null;
  /** That same cover, drawn; null until it is, and for no cover. */
  engraving?: CoverEngraving | null;
  /** The world its creator chose (its sales page's look); null is Mist. */
  world: string | null;
  /** Its membership opens it (not a purchase): a failed payment is said here. */
  byMembership: boolean;
  others: OtherPortal[];
}
