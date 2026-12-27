/**
 * The Front's load (Codex-4mxee.12.1; D2 figure 1): the shared lists the page
 * that sells an org is drawn from, for a visitor at the org's own address.
 *
 * NOTHING PERSONAL (D2's first rule, 13.1). Every read here is made with NO
 * session: the same answer for everyone who is not inside, so one copy of
 * the page can serve them all (epic 13). Who is looking is read in the
 * browser, after load.
 *
 * SHELL + STREAM. Awaited, because they are the page's structure and its SEO
 * (the head, the structured data): the catalogue, the portals, the counts and
 * the plans. Streamed: the subjects and the people, below the first screen;
 * each `.catch()`es to null, so its block keeps its box. A first screen that
 * leads with the subjects or a person awaits that one list instead, so the
 * lead never changes after the first paint.
 *
 * A FAILED READ IS MARKED (`onFail`): the page still renders with that part's
 * fallback, and the request knows it was not whole (D2 decision 5: the edge
 * keeps only a whole copy). The page is told too (`failed`), so that it need
 * not draw what could not be read as if there were none.
 */

import { coverEngravingWordFor, FOCUSES } from '@codex/validation';
import { comesWithAPlan } from '$lib/for-you/comes-with-a-plan';
import {
  countsOf,
  type FrontPortalRow,
  pieceOf,
  portalOf,
} from '$lib/front/front-data';
import {
  catalogueOf,
  drawnPieces,
  type FrontPiece,
  flagshipOf,
  focusAndLead,
  newest,
} from '$lib/front/front-model';
import type { FrontLoad, FrontRead } from '$lib/front/front-page';
import { parseStoredOverrides } from '$lib/front/stored-overrides';
import { lookIn } from '$lib/look/look';
import type { JourneyCardView } from '$lib/page-builder';
import { toTopicItem } from '$lib/server/topic-item';
import type { OrganizationData } from '$lib/types';
import { createServerApi } from './api';

/** The newest pieces the Front reads from: the taste, the lead and the counts. */
const FRONT_CATALOGUE = 50;
/** Portals: the flagship, the shelf and the head's courses (at most ten there). */
const FRONT_PORTALS = 12;
const FRONT_PEOPLE = 12;

/**
 * The rows as sent: what a portal's card draws (`journeyViewEntry`), and the
 * stage names of the lead portal only (H `c.flagship`), which the Front
 * draws by name (H kit/front.js:410). Its course, tiers and subjects no
 * card draws; `drawn`, the look's front page names a portal's words and
 * picture by its course, so that they grow into its own page.
 */
function portalRowsOf(
  rows: JourneyCardView[],
  drawn: boolean
): FrontPortalRow[] {
  const lead = flagshipOf(rows.map(portalOf));
  // Its word alone: two more addresses a portal took the page over its budget.
  const engraving = (row: JourneyCardView) => {
    const word = coverEngravingWordFor(row.coverImageUrl, row.coverEngraving);
    return word ? { engraving: word } : {};
  };
  return rows.map((row) => ({
    pageId: row.pageId,
    ...(drawn ? { courseId: row.courseId } : {}),
    slug: row.slug,
    title: row.title,
    kicker: row.kicker,
    tagline: row.tagline,
    priceCents: row.priceCents,
    // Which plans, no card of the Front asks: whether, where it has no price.
    ...(row.priceCents == null && comesWithAPlan(row) ? { onPlan: true } : {}),
    stageCount: row.stageCount,
    ...(row.pageId === lead?.id && row.stageNames
      ? { stageNames: row.stageNames }
      : {}),
    practiceCount: row.practiceCount,
    featured: row.featured,
    coverImageUrl: row.coverImageUrl,
    ...engraving(row),
    world: row.world ?? null,
    lettered: row.lettered === true,
  }));
}
export interface FrontLoadInput {
  platform: App.Platform | undefined;
  org: Pick<OrganizationData, 'id' | 'slug' | 'brandFineTune'>;
  /** A read failed: the page is drawn with its fallback. */
  onFail?: (part: string) => void;
  /**
   * Await both lead lists, whatever lead is saved, and send every focus's
   * lead piece: the studio's preview (Codex-4mxee.12.3), where an unsaved
   * lead or focus must draw at once.
   */
  everyLead?: boolean;
}

export async function loadFront({
  platform,
  org,
  onFail,
  everyLead = false,
}: FrontLoadInput): Promise<FrontLoad> {
  // No cookies: the Front's reads are the same for everyone.
  const api = createServerApi(platform);
  const failed =
    <T>(part: string, fallback: T) =>
    (): T => {
      onFail?.(part);
      return fallback;
    };
  const missed: FrontRead[] = [];
  const awaited = <T>(part: FrontRead, fallback: T) => {
    const mark = failed(part, fallback);
    return (): T => {
      missed.push(part);
      return mark();
    };
  };
  const overrides = parseStoredOverrides(org.brandFineTune?.tokenOverrides);
  const { focus, lead } = focusAndLead(overrides);

  const params = new URLSearchParams({
    orgId: org.id,
    limit: String(FRONT_CATALOGUE),
    sort: 'newest',
  });
  const portalsRead = api.access
    .listPublishedJourneys(org.id, { limit: FRONT_PORTALS })
    .catch(awaited<JourneyCardView[]>('portals', []));
  const statsRead = api.org
    .getPublicStats(org.slug)
    .catch(awaited('stats', null));
  const tiersRead = api.tiers
    .list(org.id)
    .then((tiers) =>
      tiers.map((t) => ({
        priceMonthly: t.priceMonthly,
        priceAnnual: t.priceAnnual,
      }))
    )
    .catch(awaited('tiers', null));
  const topics = api.content
    .getPublicCategories(org.id)
    .then((rows) => rows.map(toTopicItem))
    .catch(failed('topics', null));
  const people = api.org
    .getPublicCreators(
      org.slug,
      new URLSearchParams({ limit: String(FRONT_PEOPLE) })
    )
    .then((page) =>
      page.items.map((row) => ({
        id: row.id,
        name: row.name,
        username: row.username,
        avatarUrl: row.avatarUrl,
        bio: row.bio,
        contentCount: row.contentCount,
      }))
    )
    .catch(failed('people', null));

  const catalogue = await api.content
    .getPublicContent(params)
    .catch(awaited('catalogue', null));
  const [portals, stats, tiers] = await Promise.all([
    portalsRead,
    statsRead,
    tiersRead,
  ]);

  // Every piece read, mapped once; only the ones the Front draws are sent
  // (front.pageDataKb), with the sums the rest of the page reads from all.
  const pieces = newest<FrontPiece>((catalogue?.items ?? []).map(pieceOf));

  return {
    failed: missed,
    pieces: drawnPieces(pieces, everyLead ? FOCUSES : [focus]),
    catalogue: catalogueOf(pieces),
    counts: countsOf(stats, pieces, portals.length),
    portals: portalRowsOf(portals, lookIn(org.slug, overrides) === 'drawn'),
    tiers,
    leadTopics: everyLead || lead === 'subjects' ? await topics : null,
    leadPeople: everyLead || lead === 'person' ? await people : null,
    topics,
    people,
  };
}
