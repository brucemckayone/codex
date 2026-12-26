/**
 * The Front's page model (Codex-4mxee.12.1): the load's answer, mapped once
 * to what `front-view` decides from and what the blocks draw. PURE, and the
 * same on the server and in the browser, so the first HTML and the hydrated
 * page agree.
 *
 * The load sends only what the page draws (front.pageDataKb): the pieces it
 * draws, already mapped (`drawnPieces`), with the counts and the offer's two
 * numbers summed over every piece read; the portals as their rows, which the
 * portal cards draw from. Everything the Front decides reads the mapped
 * shapes (`front-data`).
 */
import type { IntroFilm } from '@codex/shared-types';
import { readFront } from '@codex/validation/pure';
import { parseStoredOverrides } from '$lib/front/stored-overrides';
import type { OrganizationData } from '$lib/types';
import { clock } from '$lib/utils/format';
import {
  type FrontPortalRow,
  imageOf,
  type PersonRow,
  personOf,
  plansOf,
  portalOf,
  type TopicRow,
  topicOf,
} from './front-data';
import {
  type FrontCatalogue,
  type FrontCounts,
  type FrontPerson,
  type FrontPiece,
  type FrontTopic,
  focusAndLead,
} from './front-model';
import {
  brandPosterColours,
  type PictureUrls,
  type PosterUrls,
  pictureOf,
  posterOf,
} from './front-poster';
import type { FrontFilm, FrontInput } from './front-view';

/** A read the Front's page waits for. */
export type FrontRead = 'catalogue' | 'portals' | 'stats' | 'tiers';

/** The Front's load, as `lib/server/front.ts` returns it. */
export interface FrontLoad {
  /**
   * The reads that failed, none when all is well: `portals: []` alone does not
   * say whether there are none or they could not be read. The streamed two say
   * it themselves (null).
   */
  failed: FrontRead[];
  /** The pieces it draws, newest first (`drawnPieces`). */
  pieces: FrontPiece[];
  /** The offer's two numbers, over every piece read (`catalogueOf`). */
  catalogue: FrontCatalogue;
  /** The org's public counts, else every piece read's own (`countsOf`). */
  counts: FrontCounts;
  portals: FrontPortalRow[];
  tiers: { priceMonthly: number; priceAnnual: number | null }[] | null;
  /** Awaited only when the first screen leads with them. */
  leadTopics: TopicRow[] | null;
  leadPeople: PersonRow[] | null;
  /** Streamed; null when the read failed. */
  topics: Promise<TopicRow[] | null>;
  people: Promise<PersonRow[] | null>;
}

export interface FrontPage {
  org: { id: string; name: string; logoUrl: string | null };
  input: FrontInput;
  poster: PosterUrls | null;
  picture: PictureUrls | null;
  film: IntroFilm | null;
  portalRows: FrontPortalRow[];
  topics: Promise<FrontTopic[] | null>;
  people: Promise<FrontPerson[] | null>;
}

const orNull = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

/** The name of the poster this org's brand draws (`brandPosterColours`). */
export function posterColoursOf(org: OrganizationData): string {
  return brandPosterColours({
    primary: org.brandColors?.primary,
    secondary: org.brandColors?.secondary,
    accent: org.brandColors?.accent,
    background: org.brandColors?.background,
    tokenOverrides: org.brandFineTune?.tokenOverrides,
  });
}

export function frontPageOf(org: OrganizationData, load: FrontLoad): FrontPage {
  const stored = readFront(org.front);
  const overrides = parseStoredOverrides(org.brandFineTune?.tokenOverrides);
  const settings = { ...stored, ...focusAndLead(overrides) };
  const base = org.mediaBaseUrl ?? null;

  const portals = load.portals.map(portalOf);

  const picture = pictureOf(stored, base);
  const intro = org.introFilm ?? null;
  // A film is one when it can play: in full, or its preview.
  const film = intro && (intro.previewUrl || intro.fullFilm) ? intro : null;
  const frontFilm: FrontFilm | null = film
    ? {
        title: film.title,
        // H writes a film's length to the nearest second: "0:29", "1:04:10".
        length: clock(Math.round(film.durationSeconds ?? 0)),
        poster: imageOf(film.posterUrl),
      }
    : null;

  const colours = posterColoursOf(org);

  return {
    org: { id: org.id, name: org.name, logoUrl: org.logoUrl },
    input: {
      name: org.name,
      line: org.description?.trim() ?? '',
      settings,
      pieces: load.pieces,
      catalogue: load.catalogue,
      portals,
      counts: load.counts,
      plans: plansOf(load.tiers),
      picture: picture
        ? {
            src: picture.src,
            srcset: picture.srcset,
            w: picture.w,
            h: picture.h,
            alt: stored.pictureAlt ?? '',
          }
        : null,
      film: frontFilm,
      leadTopics: load.leadTopics?.map(topicOf) ?? null,
      leadPeople: load.leadPeople?.map(personOf) ?? null,
    },
    poster: posterOf(stored, org.id, colours, base),
    picture,
    film,
    portalRows: load.portals,
    topics: orNull(load.topics.then((rows) => rows?.map(topicOf) ?? null)),
    people: orNull(load.people.then((rows) => rows?.map(personOf) ?? null)),
  };
}
