/**
 * The Front's data, mapped from the app's shared lists (Codex-4mxee.12.1;
 * D2 figure 1): the catalogue, the portals, the topics, the people, the
 * counts and the memberships, each to the shape `front-model` reads. PURE.
 *
 * Every list here is the same for everyone: nothing about the person looking
 * is read or kept (D2's first rule).
 */
import { coverEngravingAt } from '@codex/validation/pure';
import type { JourneyCardRow } from '$lib/components/journeys/journey-entry-card';
import { comesWithAPlan } from '$lib/for-you/comes-with-a-plan';
import { deriveContentAccessKind } from '$lib/utils/content-access';
import { getThumbnailDimensions } from '$lib/utils/image';
import { getDisplayThumbnail } from '$lib/utils/thumbnail';
import {
  craftOf,
  type FrontCounts,
  type FrontImage,
  type FrontPerson,
  type FrontPiece,
  type FrontPlans,
  type FrontPortal,
  type FrontTopic,
  type PieceAccess,
} from './front-model';

/**
 * A picture with its own size, from its stored address. An address that
 * records no size (an upload made before sizes were kept) takes the shape
 * its box asks for: the box is sized by CSS, the numbers only reserve room.
 */
export function imageOf(
  src: string | null | undefined,
  fallback: [number, number] = [1600, 900]
): FrontImage | null {
  if (!src) return null;
  const size = getThumbnailDimensions(src);
  return size
    ? { src, w: size.width, h: size.height }
    : { src, w: fallback[0], h: fallback[1] };
}

/** One row of the public catalogue (the shape `getPublicContent` returns). */
export interface CatalogueRow {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  contentType: 'video' | 'audio' | 'written';
  thumbnailUrl?: string | null;
  mediaItem: {
    durationSeconds: number | null;
    thumbnailUrl: string | null;
    hlsPreviewUrl: string | null;
  } | null;
  readingSeconds?: number | null;
  creator: { id: string; name: string | null };
  category?: string | null;
  publishedAt?: string | Date | null;
  isFree?: boolean;
  isPurchasable?: boolean;
  priceCents?: number | null;
  isTierGated?: boolean;
  isFollowerGated?: boolean;
  isTeamOnly?: boolean;
  courseOnly?: boolean;
}

/** What a visitor can do with it (H `p.access`). */
function accessOf(row: CatalogueRow): PieceAccess {
  if (row.courseOnly || row.isTeamOnly) return 'closed';
  const kind = deriveContentAccessKind({
    isFree: row.isFree ?? true,
    isPurchasable: row.isPurchasable ?? false,
    priceCents: row.priceCents ?? null,
    isTierGated: row.isTierGated ?? false,
    isFollowerGated: row.isFollowerGated ?? false,
    isTeamOnly: row.isTeamOnly ?? false,
  });
  if (kind === 'subscribers') return 'members';
  if (kind === 'team') return 'closed';
  return kind;
}

export function pieceOf(row: CatalogueRow): FrontPiece {
  const kind = row.contentType === 'written' ? 'article' : row.contentType;
  const published =
    row.publishedAt instanceof Date
      ? row.publishedAt.toISOString()
      : (row.publishedAt ?? null);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    kind,
    image: imageOf(getDisplayThumbnail(row)),
    seconds:
      kind === 'article'
        ? (row.readingSeconds ?? null)
        : (row.mediaItem?.durationSeconds ?? null),
    by: row.creator?.name ?? null,
    topic: row.category ?? null,
    access: accessOf(row),
    priceCents: row.priceCents ?? null,
    preview: kind !== 'article' && Boolean(row.mediaItem?.hlsPreviewUrl),
    publishedAt: published,
    desc: row.description ?? null,
  };
}

/** One published portal (the shape `listPublishedJourneys` returns). */
export interface PortalRow {
  pageId: string;
  slug: string;
  title: string;
  tagline: string | null;
  kicker?: string | null;
  priceCents: number | null;
  stageCount: number;
  stageNames?: string[];
  practiceCount: number;
  featured: boolean;
  coverImageUrl: string | null;
  includedInTierIds?: readonly string[] | null;
  /** Sent in place of the plans (`comesWithAPlan`). */
  onPlan?: boolean;
}

/**
 * A portal's row as the Front sends it (front.pageDataKb): what `portalOf`
 * and the portal's card (`journeyViewEntry`) read, and nothing more.
 */
export type FrontPortalRow = PortalRow &
  JourneyCardRow & {
    courseId?: string;
    /** The word of the cover's engraving, once there is one ({@link engravingOf}). */
    engraving?: string;
  };

/** A portal's cover as an engraving, once there is one: a look may draw it. */
export const engravingOf = (
  row: Pick<FrontPortalRow, 'coverImageUrl' | 'engraving'>
) => coverEngravingAt(row.coverImageUrl, row.engraving);

export function portalOf(row: PortalRow): FrontPortal {
  return {
    id: row.pageId,
    slug: row.slug,
    title: row.title,
    desc: row.tagline,
    image: imageOf(row.coverImageUrl),
    stages: row.stageCount,
    stageNames: row.stageNames ?? [],
    practices: row.practiceCount,
    priceCents: row.priceCents,
    onPlan: comesWithAPlan(row),
    featured: row.featured,
  };
}

/** One topic (the shape `getPublicCategories` returns). */
export interface TopicRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  /** The creator's few words before its name: "To settle". */
  leadIn?: string | null;
  coverImageUrl: string | null;
  contentCount?: number;
}

export function topicOf(row: TopicRow): FrontTopic {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    blurb: row.description,
    image: imageOf(row.coverImageUrl, [800, 600]),
    count: row.contentCount ?? 0,
  };
}

/** One of the org's people (the shape `getPublicCreators` returns). */
export interface PersonRow {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  bio: string | null;
  contentCount: number;
}

export function personOf(row: PersonRow): FrontPerson {
  const name = row.name || row.username || '';
  return {
    id: row.id,
    name,
    first: name.split(/\s+/)[0] ?? name,
    username: row.username,
    image: imageOf(row.avatarUrl, [400, 400]),
    craft: craftOf(row.bio),
    bio: row.bio?.trim() || null,
    count: row.contentCount,
  };
}

/** The cheapest monthly plan, with its own yearly price (the landing's rule). */
export function plansOf(
  tiers: readonly { priceMonthly: number; priceAnnual: number | null }[] | null
): FrontPlans | null {
  if (!tiers || tiers.length === 0) return null;
  const cheapest = tiers.reduce((a, b) =>
    b.priceMonthly < a.priceMonthly ? b : a
  );
  return {
    monthlyCents: cheapest.priceMonthly,
    yearlyCents: cheapest.priceAnnual,
  };
}

/** The org's public counts, with the catalogue's own where the counts were not read. */
export function countsOf(
  stats: {
    content: { total: number; video: number; audio: number; written: number };
    totalDurationSeconds: number;
    creators: number;
  } | null,
  pieces: readonly FrontPiece[],
  portals: number
): FrontCounts {
  const by = (k: FrontPiece['kind']) =>
    pieces.filter((p) => p.kind === k).length;
  const seconds =
    stats?.totalDurationSeconds ??
    pieces
      .filter((p) => p.kind !== 'article')
      .reduce((sum, p) => sum + (p.seconds ?? 0), 0);
  return {
    pieces: stats?.content.total ?? pieces.length,
    films: stats?.content.video ?? by('video'),
    recordings: stats?.content.audio ?? by('audio'),
    essays: stats?.content.written ?? by('article'),
    portals,
    people: stats?.creators ?? 0,
    hours: Math.max(1, Math.round(seconds / 3600)),
  };
}
