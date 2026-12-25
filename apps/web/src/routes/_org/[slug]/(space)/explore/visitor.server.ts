/**
 * Explore, for somebody who has not joined, where the org's look draws it:
 * all there is, read once, so that every choice has its count and a press
 * asks the server nothing.
 *
 * It is the public list to its end (`readEveryPiece`: 50 a page, the newest
 * 300 at most), each page the slot every visitor's read already shares, with
 * the topics, the portals and the people beside it. A piece is cut to what a
 * card needs: twenty-five of them weigh less than the twelve whole rows
 * today's page is sent.
 *
 * Each read says by itself that it failed, and none of them fails the page.
 */

import type { ForYouRead } from '$lib/for-you/types';
import type { Piece, PieceType } from '$lib/kinds/filters';
import type { MakerSays } from '$lib/look/drawn/explore/visitor';
import { HOLDS_NOTHING } from '$lib/look/drawn/piece';
import { type PiecesRead, PORTALS_PAGE_LIMIT } from '$lib/org-copy/sets';
import type { ExploreShelves } from '$lib/org-copy/views/explore';
import { readAccess, readEveryPiece, readTopics } from '$lib/server/kind-view';
import type { Place } from '$lib/server/org-place';
import { logReadFailure } from '$lib/server/read-failure';
import type { TopicPerson, TopicPortal } from '$lib/topics/page';

export interface VisitorExplore {
  shelves: ExploreShelves;
  portals: ForYouRead<TopicPortal[]>;
  /** What each piece is about, in a line, by its id: a piece keeps no words. */
  about: Record<string, string>;
  /** What each maker here says of themselves, by their id: only who says something. */
  makers: Record<string, MakerSays>;
}

/** Where else a maker is, in the order it is said. */
const PLACES = ['website', 'instagram', 'youtube', 'twitter'] as const;
/** Only an address that leaves for the web is a link. */
const isWeb = (href: string | undefined): href is string =>
  /^https?:\/\//i.test(href ?? '');

/** Everybody a space can have: as today's page reads them. */
const PEOPLE_LIMIT = 100;
/** A line under a card. */
const LINE = 140;

/** Its first sentence, or as many whole words as a line holds. */
export function firstLine(text: string | null | undefined): string {
  const words = (text ?? '').replace(/\s+/g, ' ').trim();
  const [sentence = ''] = words.split(/(?<=[.?!])\s/);
  if (sentence.length <= LINE) return sentence;
  return `${sentence.slice(0, LINE).replace(/\s+\S*$/, '')}…`;
}

/** One list, as the kinds it is made of: read together, so not read together. */
function kindsOf(
  read: Awaited<ReturnType<typeof readEveryPiece>> | null
): ExploreShelves['kinds'] {
  const of = (type: PieceType): PiecesRead => {
    if (!read) return { ok: false };
    const pieces = read.pieces
      .filter((piece) => piece.contentType === type)
      // Every one of them is this space's: the page knows which that is.
      .map(({ organizationSlug: _, ...piece }): Piece => piece);
    return { ok: true, pieces, total: pieces.length, capped: read.capped };
  };
  return { video: of('video'), audio: of('audio'), written: of('written') };
}

export async function readForVisitor({
  api,
  org,
  user,
}: Pick<Place, 'api' | 'org' | 'user'>): Promise<VisitorExplore> {
  const said = new Map<string, string | null>();
  const failed = (what: string) => (error: unknown) => {
    logReadFailure(
      `Explore for a visitor: ${what} not read`,
      { orgId: org.id },
      error
    );
    return null;
  };
  const [list, topics, portals, people, access] = await Promise.all([
    readEveryPiece(api, { orgId: org.id }, undefined, said).catch(
      failed('pieces')
    ),
    readTopics(api, org.id),
    api.access
      .listPublishedJourneys(org.id, { limit: PORTALS_PAGE_LIMIT })
      .catch(failed('portals')),
    api.org
      .getPublicCreators(
        org.slug,
        new URLSearchParams({ limit: String(PEOPLE_LIMIT) })
      )
      .catch(failed('people')),
    // Signed in and not joined, they may still have bought something here.
    user
      ? readAccess(api, org.id)
      : { ok: true as const, value: HOLDS_NOTHING },
  ]);

  const made = new Set(list?.pieces.map(({ creator }) => creator.id));
  const makers: Record<string, MakerSays> = {};
  for (const { id, bio, socialLinks } of people?.items ?? []) {
    const links = PLACES.flatMap((to) => {
      const href = socialLinks?.[to];
      return isWeb(href) ? { to, href } : [];
    });
    if (made.has(id) && (bio || links.length > 0)) makers[id] = { bio, links };
  }
  const about: Record<string, string> = {};
  for (const [id, text] of said) {
    const line = firstLine(text);
    if (line) about[id] = line;
  }
  return {
    shelves: {
      kinds: kindsOf(list),
      topics,
      people: (people?.items ?? []).map(
        ({ id, name, username, avatarUrl }): TopicPerson => ({
          id,
          name,
          username,
          avatarUrl,
        })
      ),
      access,
    },
    portals: portals ? { ok: true, value: portals } : { ok: false },
    about,
    makers,
  };
}
