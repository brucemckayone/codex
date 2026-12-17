/**
 * The Front's page model (Codex-4mxee.12.1): the load's answer, mapped once
 * to what `front-view` decides from and what the blocks draw. PURE, and the
 * same on the server and in the browser, so the first HTML and the hydrated
 * page agree.
 *
 * The load sends the shared lists as the API gave them (the cards and the
 * portal cards draw from those rows); everything the Front itself decides
 * reads the mapped shapes (`front-data`).
 */
import type { IntroFilm } from '@codex/shared-types';
import { readFront } from '@codex/validation';
import { parseStoredOverrides } from '$lib/front/stored-overrides';
import type { JourneyCardView } from '$lib/page-builder';
import type { OrganizationData } from '$lib/types';
import {
  type CatalogueRow,
  countsOf,
  imageOf,
  type PersonRow,
  personOf,
  pieceOf,
  plansOf,
  portalOf,
  type TopicRow,
  topicOf,
} from './front-data';
import {
  type FrontPerson,
  type FrontTopic,
  focusAndLead,
  newest,
} from './front-model';
import {
  brandPosterColours,
  type PictureUrls,
  type PosterUrls,
  pictureOf,
  posterOf,
} from './front-poster';
import { clock, type FrontFilm, type FrontInput } from './front-view';

/** What the org's public counts read gives (`getPublicStats`). */
export interface FrontStats {
  content: { total: number; video: number; audio: number; written: number };
  totalDurationSeconds: number;
  creators: number;
}

/** The Front's load, as `lib/server/front.ts` returns it. */
export interface FrontLoad {
  pieces: CatalogueRow[];
  portals: JourneyCardView[];
  stats: FrontStats | null;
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
  portalRows: JourneyCardView[];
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

  const pieces = newest(load.pieces.map(pieceOf));
  const portals = load.portals.map(portalOf);
  const counts = countsOf(load.stats, pieces, portals.length);

  const picture = pictureOf(stored, base);
  const intro = org.introFilm ?? null;
  // A film is one when it can play: in full, or its preview.
  const film = intro && (intro.previewUrl || intro.fullFilm) ? intro : null;
  const frontFilm: FrontFilm | null = film
    ? {
        title: film.title,
        length: clock(film.durationSeconds),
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
      pieces,
      portals,
      counts,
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
