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
 * keeps only a whole copy).
 */

import { portalOf } from '$lib/front/front-data';
import { flagshipOf, focusAndLead } from '$lib/front/front-model';
import type { FrontLoad } from '$lib/front/front-page';
import { parseStoredOverrides } from '$lib/front/stored-overrides';
import type { JourneyCardView } from '$lib/page-builder';
import type { OrganizationData } from '$lib/types';
import { createServerApi } from './api';

/** The newest pieces the Front reads from: the taste, the lead and the counts. */
const FRONT_CATALOGUE = 50;
/** Portals: the flagship, the shelf and the head's courses (at most ten there). */
const FRONT_PORTALS = 12;
const FRONT_PEOPLE = 12;

/** The rows as sent: the lead portal (H `c.flagship`) keeps its stage names, the others drop theirs. */
function leadStagesOnly(rows: JourneyCardView[]): JourneyCardView[] {
  const lead = flagshipOf(rows.map(portalOf));
  return rows.map(({ stageNames, ...row }) =>
    row.pageId === lead?.id && stageNames ? { ...row, stageNames } : row
  );
}
export interface FrontLoadInput {
  platform: App.Platform | undefined;
  org: Pick<OrganizationData, 'id' | 'slug' | 'brandFineTune'>;
  /** A read failed: the page is drawn with its fallback. */
  onFail?: (part: string) => void;
  /**
   * Await both lead lists, whatever lead is saved: the studio's preview
   * (Codex-4mxee.12.3), where an unsaved lead must draw at once.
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
  const { lead } = focusAndLead(
    parseStoredOverrides(org.brandFineTune?.tokenOverrides)
  );

  const params = new URLSearchParams({
    orgId: org.id,
    limit: String(FRONT_CATALOGUE),
    sort: 'newest',
  });
  const portalsRead = api.access
    .listPublishedJourneys(org.id, { limit: FRONT_PORTALS })
    .catch(failed<JourneyCardView[]>('portals', []));
  const statsRead = api.org
    .getPublicStats(org.slug)
    .catch(failed('stats', null));
  const tiersRead = api.tiers
    .list(org.id)
    .then((tiers) =>
      tiers.map((t) => ({
        priceMonthly: t.priceMonthly,
        priceAnnual: t.priceAnnual,
      }))
    )
    .catch(failed('tiers', null));
  const topics = api.content
    .getPublicCategories(org.id)
    .then((rows) =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        description: row.description,
        coverImageUrl: row.coverImageUrl,
        contentCount: row.contentCount,
      }))
    )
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
    .catch(failed('catalogue', null));
  const [portals, stats, tiers] = await Promise.all([
    portalsRead,
    statsRead,
    tiersRead,
  ]);

  return {
    // Only what the Front draws: the rows are part of every visitor's page.
    pieces: (catalogue?.items ?? []).map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      description: row.description,
      contentType: row.contentType,
      thumbnailUrl: row.thumbnailUrl,
      mediaItem: row.mediaItem
        ? {
            durationSeconds: row.mediaItem.durationSeconds,
            thumbnailUrl: row.mediaItem.thumbnailUrl,
            hlsPreviewUrl: row.mediaItem.hlsPreviewUrl,
          }
        : null,
      readingSeconds: row.readingSeconds ?? null,
      creator: { id: row.creator.id, name: row.creator.name },
      category: row.category,
      publishedAt: row.publishedAt,
      isFree: row.isFree,
      isPurchasable: row.isPurchasable,
      priceCents: row.priceCents,
      isTierGated: row.isTierGated,
      isFollowerGated: row.isFollowerGated,
      isTeamOnly: row.isTeamOnly,
      courseOnly: row.courseOnly,
    })),
    // Only the lead portal's stages are drawn, by name (H kit/front.js:410):
    // the others keep their count and send no names.
    portals: leadStagesOnly(portals),
    stats,
    tiers,
    leadTopics: everyLead || lead === 'subjects' ? await topics : null,
    leadPeople: everyLead || lead === 'person' ? await people : null,
    topics,
    people,
  };
}
