/**
 * The piece's own page (Codex-4mxee.9.2; prototype H, `kit/piece.js`): its
 * small pure parts, so they are tested without a browser.
 *
 * - The meta line under the title: "Video, 20 min".
 * - Where a piece under way picks up ("Resume from 9:24"), by H's rule: past
 *   2% and short of 95%.
 * - Every portal the piece is in (the app's journey aside named only the
 *   first), with its place in each and how far you are in yours.
 * - More from the same maker, four.
 */
import { getOrgInsideNav, isPlaceCurrent } from '$lib/config/navigation';
import { romanOf } from '$lib/for-you/portal-path';
import { portalTakesOf, takesLabel } from '$lib/for-you/takes';
import type { ForYouAccess } from '$lib/for-you/types';
import type { ContentCourseLink } from '$lib/journeys/types';
import { formatDurationHuman } from '$lib/utils/format';
import { getDisplayThumbnail } from '$lib/utils/thumbnail';
import * as m from '$paraglide/messages';

export type PieceKind = 'video' | 'audio' | 'written';

const KIND: Record<string, (() => string) | undefined> = {
  video: m.piece_kind_video,
  audio: m.piece_kind_audio,
  written: m.piece_kind_written,
};

/**
 * The kind and its length: "Video, 20 min", "Article, 6 min read". The
 * content row's `contentType` is a plain string; a kind it does not know
 * names nothing and shows the length alone.
 */
export function kindLine(
  kind: PieceKind | (string & {}),
  seconds: number | null | undefined
): string {
  const name = KIND[kind]?.() ?? '';
  const length = formatDurationHuman(seconds ? Math.round(seconds) : 0);
  if (!name || !length) return name || length;
  return kind === 'written'
    ? m.piece_meta_read({ kind: name, length })
    : m.piece_meta({ kind: name, length });
}

export interface PieceProgress {
  positionSeconds: number;
  durationSeconds: number;
  completed: boolean;
}

/** Where to pick up (seconds), or null: barely begun, nearly done or finished starts over. */
export function resumeSeconds(
  progress: PieceProgress | null | undefined
): number | null {
  if (!progress || progress.completed || progress.durationSeconds <= 0)
    return null;
  const percent = (progress.positionSeconds / progress.durationSeconds) * 100;
  return percent > 2 && percent < 95 ? progress.positionSeconds : null;
}

/** A position as a clock: "9:24", "1:02:03". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

/** Where the piece sits in one portal: "Practice 4 of 11, in stage 2, Listening". */
export interface PortalPlace {
  position: number;
  total: number;
  stageNumber: number;
  stageName: string;
}

/**
 * A portal the piece is in, as the content's course read gives it
 * ({@link ContentCourseLink}). The cover and place fields are optional here
 * so a content-api from before them (Codex-4mxee.9) still reads: a row then
 * has no picture and no place.
 */
export type PieceCourse = Pick<
  ContentCourseLink,
  'id' | 'slug' | 'title' | 'organizationSlug'
> &
  Partial<
    Pick<
      ContentCourseLink,
      | 'coverImageUrl'
      | 'stage'
      | 'position'
      | 'total'
      | 'priceCents'
      | 'includedInTierIds'
    >
  >;

/** One of your portals, as the sidebar's read has it. */
export interface YourPortal {
  id: string;
  percent: number;
  done: number;
  total: number;
}

export interface PiecePortal extends PieceCourse {
  coverImageUrl: string | null;
  place: PortalPlace | null;
  /** How far you are, when it is one of yours; null otherwise. */
  mine: { percent: number; done: number; total: number } | null;
  /**
   * What a portal that is not yours takes, in words (H, `portalsPart`):
   * "Open to you", its price, or "Included with membership". Null for one
   * of yours, and when the person's access is unread (no guess).
   */
  takes: string | null;
}

/** A visitor's access: no team, no plan, follows nothing, bought nothing. */
export const NOBODY_ACCESS: ForYouAccess = Object.freeze({
  team: false,
  tierId: null,
  following: false,
  bought: [],
});

/**
 * What a portal you are not in takes, by part 6's rules
 * ({@link portalTakesOf}): open to the team, to one who bought it and to a
 * member whose plan includes it ("Open to you", as H writes it), else its
 * price, else Members.
 */
function portalTakesWords(
  course: PieceCourse,
  access: ForYouAccess
): string | null {
  // Not yours, so the "yours" set is empty and the page id is never read.
  const takes = portalTakesOf(
    {
      pageId: course.id,
      courseId: course.id,
      priceCents: course.priceCents ?? null,
      includedInTierIds: course.includedInTierIds ?? [],
    },
    access,
    new Set()
  );
  return takes.kind === 'open' || takes.kind === 'bought'
    ? m.piece_portal_open()
    : takesLabel(takes);
}

/**
 * Every portal the piece is in, in the read's order, with how far you are
 * in yours and what the others take. `access` is the person's (a visitor's
 * is nobody's); null when it could not be read, so the others say nothing.
 */
export function portalRows(
  courses: readonly PieceCourse[],
  yours: readonly YourPortal[],
  access: ForYouAccess | null = null
): PiecePortal[] {
  return courses.map((course) => {
    const mine = yours.find((y) => y.id === course.id);
    const { stage, position, total } = course;
    return {
      ...course,
      coverImageUrl: course.coverImageUrl ?? null,
      // A place needs all three; the read leaves stage and position null
      // when the piece is not itself a published practice there.
      place:
        stage && position && total
          ? {
              position,
              total,
              stageNumber: stage.number,
              stageName: stage.name,
            }
          : null,
      mine: mine
        ? { percent: mine.percent, done: mine.done, total: mine.total }
        : null,
      takes: mine || !access ? null : portalTakesWords(course, access),
    };
  });
}

/** The words over the portals: a free piece upsells the first; anything else says where it sits. */
export function portalsHead(
  rows: readonly PiecePortal[],
  free: boolean
): { kicker: string; title: string; line: string } {
  const first = rows[0]?.title ?? '';
  if (free) {
    return {
      kicker: m.piece_portals_free_kicker(),
      title: m.piece_portals_free_title({ title: first }),
      line: m.piece_portals_free_line({ title: first }),
    };
  }
  if (rows.length > 1) {
    return {
      kicker: m.piece_portals_many_kicker({ count: String(rows.length) }),
      title: m.piece_portals_many_title(),
      line:
        rows.length === 2
          ? m.piece_portals_line_either()
          : m.piece_portals_line_any(),
    };
  }
  return {
    kicker: m.piece_portals_one_kicker(),
    title: first,
    line: m.piece_portals_one_line({ title: first }),
  };
}

/**
 * Where it sits in one portal, in words. H numbers stages as the portal's
 * own path does (I, II, III), and leaves out a name that only repeats the
 * number ("Stage 3", the name a new stage starts with).
 */
export function placeLine(place: PortalPlace): string {
  const numbers = {
    position: String(place.position),
    total: String(place.total),
    stage: romanOf(place.stageNumber),
  };
  return /^stage\b/i.test(place.stageName.trim())
    ? m.piece_portal_place_unnamed(numbers)
    : m.piece_portal_place({ ...numbers, name: place.stageName });
}

/** How many of the maker's other pieces sit beside the piece. */
export const MORE_SHOWN = 4;

/** The maker's other pieces, never this one, four at most, in the order given. */
export function moreFromMaker<
  T extends { id: string; creator: { id: string } },
>(
  items: readonly T[],
  piece: { id: string; creatorId: string | null | undefined }
): T[] {
  if (!piece.creatorId) return [];
  return items
    .filter(
      (item) => item.id !== piece.id && item.creator.id === piece.creatorId
    )
    .slice(0, MORE_SHOWN);
}

let savedRead = false;
/**
 * True once a visit: the page reads Saved from the server the first time a
 * piece page opens, since this device's copy may be older (saved elsewhere).
 */
export function freshSaved(): boolean {
  if (savedRead) return false;
  savedRead = true;
  return true;
}

/** What Save keeps: the card fields, from the page's own row. */
export type SavedContent = import('@codex/access').SavedItem['content'];

export function savedOf(
  row: {
    id: string;
    slug: string | null;
    title: string;
    description?: string | null;
    thumbnailUrl?: string | null;
    contentType: string;
    mediaItem?: {
      durationSeconds: number | null;
      thumbnailUrl?: string | null;
    } | null;
    organizationId: string | null;
    categorySlugs?: readonly string[] | null;
    publishedAt?: Date | string | null;
    readingSeconds?: number | null;
  },
  organizationSlug: string | null
): SavedContent {
  const at = row.publishedAt ? new Date(row.publishedAt) : null;
  return {
    id: row.id,
    slug: row.slug ?? row.id,
    title: row.title,
    description: row.description ?? '',
    thumbnailUrl: getDisplayThumbnail(row),
    contentType: row.contentType,
    durationSeconds: row.mediaItem?.durationSeconds ?? 0,
    organizationId: row.organizationId,
    organizationSlug,
    categorySlugs: [...(row.categorySlugs ?? [])],
    publishedAt: at && Number.isFinite(at.getTime()) ? at.toISOString() : null,
    readingSeconds: row.readingSeconds ?? null,
  };
}

const KIND_PLACE: Record<string, () => string> = {
  '/watch': m.frame_kind_watch,
  '/listen': m.frame_kind_listen,
  '/read': m.frame_kind_read,
};

/**
 * Where Back goes, in words (H: "Back to For you"): the place you came from,
 * by the frame's own names. From a direct link Back goes to For you.
 */
export function backWord(from: string | null): string {
  if (from === null)
    return m.piece_back_to({ place: getOrgInsideNav()[0]?.label ?? '' });
  const kind = KIND_PLACE[from];
  if (kind) return m.piece_back_to({ place: kind() });
  const place = getOrgInsideNav().find((link) => isPlaceCurrent(link, from));
  return place ? m.piece_back_to({ place: place.label }) : m.piece_back();
}

/**
 * A recording's still waveform before it plays (H, kit/piece.js `wave`): 56
 * bar heights in percent, drawn from the piece's id, so it has the same shape
 * every time. Decoration, never data.
 */
export function waveOf(id: string, bars = 56): number[] {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return Array.from({ length: bars }, (_, i) => {
    h = (h * 1103515245 + 12345) >>> 0;
    const base = 0.35 + 0.5 * Math.abs(Math.sin(i / 5));
    return Math.round((base * 0.7 + (((h >>> 16) % 100) / 100) * 0.3) * 100);
  });
}
