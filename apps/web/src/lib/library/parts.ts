/**
 * Your library, one page (Codex-4mxee.7.2; prototype H, kit/library.js,
 * rounds L1 and L2): the rules, as pure functions so they are tested without
 * a browser.
 *
 * A part for each kind of thing that is yours, in H's order: In progress,
 * Your portals, Saved, Bought, Finished, and History last (lhist=part).
 * Finished is History's finished pieces (H's `done`, Codex-4mxee.10.6), so
 * the two never disagree about a finish. H's History also holds what you
 * only opened; the app keeps no record of that yet, so here both hold the
 * same pieces, Finished by their length and History as "Finished".
 *
 * Each thing is drawn as one compact row (lrow=rows), its kind an icon; the
 * filters (Kind, Topic, Order) apply to every part, come only with six or
 * more things (round 6's LIB_MIN), and live in the URL so search carries
 * them ("In your library").
 */
import type { SavedItem } from '@codex/access';
import type { LibraryItem } from '$lib/collections';
import type { EnrolledCourseSummary } from '$lib/journeys/types';
import {
  getEnrolledCourseAccessState,
  getLibraryDisputeState,
} from '$lib/subscription/library-access';
import { isInProgress } from '$lib/utils/continue-watching';
import { formatDurationHuman } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import { historyFinishedAt } from './history';

// ── The parts ─────────────────────────────────────────────────────────────

export type LibPart =
  | 'progress'
  | 'portals'
  | 'saved'
  | 'bought'
  | 'finished'
  | 'history';
/** H's order; History last. */
export const LIB_PARTS: readonly LibPart[] = [
  'progress',
  'portals',
  'saved',
  'bought',
  'finished',
  'history',
];

export type LibKind = 'video' | 'audio' | 'written' | 'portal';
export const LIB_KINDS: readonly LibKind[] = [
  'video',
  'audio',
  'written',
  'portal',
];

/** H's four: the part's own most recent, Newest (published), Shortest, A to Z. */
export type LibOrder = 'recent' | 'new' | 'short' | 'az';
export const LIB_ORDERS: readonly LibOrder[] = ['recent', 'new', 'short', 'az'];

/** The filters come only with this many things or more (round 6's LIB_MIN). */
export const LIB_MIN = 6;
/** How many of a part the whole library shows (a phone shows three, by CSS). */
export const PART_SHOWN = 6;
/** A part with more than this many says See all. */
export const PART_SEE_ALL_OVER = 3;

/** One thing, as every part draws it. */
export interface LibEntry {
  /** Unique across kinds: a portal and a piece never share one. */
  key: string;
  id: string;
  kind: LibKind;
  title: string;
  href: string;
  image: string | null;
  /** When it last happened to you, as its part counts it (ISO). */
  when: string | null;
  /** How far, 1 to 100, where it is part-way; null otherwise. */
  pct: number | null;
  /** Its quiet line: time left, its length, how far a portal is, Finished. */
  line: string;
  /** What is left of it where part-way, its length otherwise (for Shortest). */
  minutes: number | null;
  /** When the piece was published (ISO), for Newest; null for a portal or an undated row. */
  published: string | null;
  topics: readonly string[];
  /** Paused by an open payment dispute (Codex-2hxff.60). */
  paused: boolean;
  /** A portal walked to its end. */
  done: boolean;
}

export type LibParts = Record<LibPart, LibEntry[]>;

export interface LibLinks {
  content: (content: LibraryItem['content']) => string;
  portal: (
    course: EnrolledCourseSummary['course'] & { slug: string }
  ) => string;
}

export interface LibSource {
  orgId: string;
  items: readonly LibraryItem[];
  saved: readonly SavedItem[];
  portals: readonly EnrolledCourseSummary[];
  links: LibLinks;
}

const KIND_OF: Record<string, LibKind> = {
  video: 'video',
  audio: 'audio',
  written: 'written',
  article: 'written',
};

const kindOf = (contentType: string): LibKind =>
  KIND_OF[contentType] ?? 'video';

/** A piece's length in words: "16 min", or an article's "6 min read". */
function lengthLine(kind: LibKind, seconds: number | null | undefined): string {
  if (!seconds) return '';
  if (kind === 'written')
    return m.card_meta_read_minutes({
      minutes: String(Math.max(1, Math.round(seconds / 60))),
    });
  return formatDurationHuman(seconds);
}

/** Paused by an open payment dispute: the library's one rule for it. */
const pausedPiece = (item: LibraryItem): boolean =>
  getLibraryDisputeState({
    accessType: item.accessType,
    organizationSlug: item.content.organizationSlug ?? null,
    purchaseDisputedAt: item.purchase?.disputedAt ?? null,
  }).kind === 'disputed';

const newestFirst = (a: LibEntry, b: LibEntry) =>
  Date.parse(b.when ?? '') - Date.parse(a.when ?? '') || 0;

/**
 * How long a piece runs: its media's length, or an article's reading time
 * (the public list's rule, carried on the library's rows).
 */
const secondsOf = (content: LibraryItem['content']): number | null =>
  (kindOf(content.contentType) === 'written' ? content.readingSeconds : null) ||
  content.durationSeconds ||
  null;

function pieceEntry(
  content: LibraryItem['content'],
  links: LibLinks,
  over: Partial<LibEntry> & Pick<LibEntry, 'line'>
): LibEntry {
  const kind = kindOf(content.contentType);
  const length = secondsOf(content);
  return {
    key: `piece:${content.id}`,
    id: content.id,
    kind,
    title: content.title,
    href: links.content(content),
    image: content.thumbnailUrl,
    when: null,
    pct: null,
    minutes: length ? length / 60 : null,
    published: content.publishedAt ?? null,
    topics: content.categorySlugs ?? [],
    paused: false,
    done: false,
    ...over,
  };
}

/** A portal's how-far line, as the sidebar and For you word it. */
function portalLine(progress: EnrolledCourseSummary['progress']): string {
  if (progress.status === 'not-started' || progress.done <= 0)
    return m.for_you_portal_not_started();
  if (progress.status === 'completed' || progress.done >= progress.total)
    return m.for_you_portal_finished();
  return m.for_you_portal_practices({
    done: String(progress.done),
    total: String(progress.total),
  });
}

/** What is yours here, part by part, each in its own most-recent order. */
export function libraryParts(source: LibSource): LibParts {
  const { orgId, links } = source;
  const here = source.items.filter(
    (item) => item.content.organizationId === orgId
  );
  const pausedLine = m.access_paused_dispute_label();

  const progress = here
    .filter(isInProgress)
    .map((item) => {
      const total =
        item.progress.durationSeconds || item.content.durationSeconds || 0;
      const left =
        total > 0 ? Math.max(0, total - item.progress.positionSeconds) : 0;
      const paused = pausedPiece(item);
      const pct =
        total > 0
          ? (item.progress.positionSeconds / total) * 100
          : item.progress.percentComplete;
      return pieceEntry(item.content, links, {
        when: item.progress.updatedAt,
        pct: Math.max(1, Math.min(100, Math.round(pct))),
        minutes: left > 0 ? left / 60 : null,
        paused,
        line: paused
          ? pausedLine
          : left > 0
            ? m.library_time_remaining({
                time: formatDurationHuman(Math.round(left)),
              })
            : m.yl_line_part_way(),
      });
    })
    .sort(newestFirst);

  const portals: LibEntry[] = [];
  for (const summary of source.portals) {
    const { course, progress: walked } = summary;
    if (!course.slug) continue;
    const paused = getEnrolledCourseAccessState(summary).kind === 'disputed';
    const partWay = walked.done > 0 && walked.done < walked.total;
    portals.push({
      key: `portal:${course.id}`,
      id: course.id,
      kind: 'portal',
      title: course.title,
      href: links.portal({ ...course, slug: course.slug }),
      image: course.coverImageUrl,
      when: summary.enrollment.lastActivityAt ?? summary.enrollment.enrolledAt,
      pct: partWay
        ? Math.max(1, Math.min(100, Math.round(walked.percent)))
        : null,
      line: paused ? pausedLine : portalLine(walked),
      minutes: null,
      published: null,
      topics: [],
      paused,
      done: walked.total > 0 && walked.done >= walked.total,
    });
  }

  const saved = source.saved
    .filter((item) => item.content.organizationId === orgId)
    .map((item) =>
      pieceEntry(item.content, links, {
        when: item.savedAt,
        line: lengthLine(
          kindOf(item.content.contentType),
          secondsOf(item.content)
        ),
      })
    )
    .sort(newestFirst);

  const bought = here
    .filter((item) => item.accessType === 'purchased' && item.purchase)
    .map((item) => {
      const paused = pausedPiece(item);
      return pieceEntry(item.content, links, {
        when: item.purchase?.purchasedAt ?? null,
        paused,
        line: paused
          ? pausedLine
          : lengthLine(
              kindOf(item.content.contentType),
              secondsOf(item.content)
            ),
      });
    })
    .sort(newestFirst);

  const history: LibEntry[] = [];
  for (const item of here) {
    const at = historyFinishedAt(item);
    if (!at) continue;
    history.push(
      pieceEntry(item.content, links, { when: at, line: m.yl_line_finished() })
    );
  }
  history.sort(newestFirst);

  // H's Finished: History's finished pieces, each by its length.
  const finished = history.map((entry) => ({
    ...entry,
    line: lengthLine(entry.kind, entry.minutes ? entry.minutes * 60 : null),
  }));

  return { progress, portals, saved, bought, finished, history };
}

/**
 * Every thing that is yours, once: Everything's count and what the filters
 * look through on the whole library. As H's: History (what you opened) is
 * left out, and what you finished counts through Finished.
 */
export function everyOf(parts: LibParts): LibEntry[] {
  const seen = new Map<string, LibEntry>();
  for (const part of LIB_PARTS) {
    if (part === 'history') continue;
    for (const entry of parts[part])
      if (!seen.has(entry.key)) seen.set(entry.key, entry);
  }
  return [...seen.values()];
}

/** Whether the library has its filters: six things or more. */
export const libHas = (parts: LibParts): boolean =>
  everyOf(parts).length >= LIB_MIN;

// ── The URL: the part you are on, and the filters ─────────────────────────

export interface LibFilters {
  kind: LibKind | null;
  topic: string | null;
  ord: LibOrder;
}

export const NO_LIB_FILTERS: LibFilters = {
  kind: null,
  topic: null,
  ord: 'recent',
};

const oneOf = <T extends string>(
  values: readonly T[],
  value: string | null
): T | null =>
  value !== null && (values as readonly string[]).includes(value)
    ? (value as T)
    : null;

export function readLibPart(params: URLSearchParams): LibPart | null {
  return oneOf(LIB_PARTS, params.get('part'));
}

export function readLibFilters(params: URLSearchParams): LibFilters {
  return {
    kind: oneOf(LIB_KINDS, params.get('kind')),
    topic: params.get('topic') || null,
    ord: oneOf(LIB_ORDERS, params.get('ord')) ?? 'recent',
  };
}

/** How many filters are on (Order counts once it is not the part's own). */
export const libFiltersOn = (f: LibFilters): number =>
  (f.kind ? 1 : 0) + (f.topic ? 1 : 0) + (f.ord !== 'recent' ? 1 : 0);

/**
 * The library's URL with a part and filters, every other parameter kept. A
 * default is left out, so the plain page is plain `/library`.
 */
export function libHref(
  url: Pick<URL, 'pathname' | 'searchParams'>,
  next: { part?: LibPart | null; filters?: LibFilters }
): string {
  const params = new URLSearchParams(url.searchParams);
  const part =
    next.part === undefined ? readLibPart(url.searchParams) : next.part;
  const f = next.filters ?? readLibFilters(url.searchParams);
  const set = (key: string, value: string | null) =>
    value ? params.set(key, value) : params.delete(key);
  set('part', part);
  set('kind', f.kind);
  set('topic', f.topic);
  set('ord', f.ord === 'recent' ? null : f.ord);
  const query = params.toString();
  return `${url.pathname}${query ? `?${query}` : ''}`;
}

// ── Filtering ─────────────────────────────────────────────────────────────

type Facet = 'kind' | 'topic';

/** One filter test, with one of them left out (each choice counts what it would leave). */
export function passes(entry: LibEntry, f: LibFilters, skip?: Facet): boolean {
  if (skip !== 'kind' && f.kind && entry.kind !== f.kind) return false;
  if (skip !== 'topic' && f.topic && !entry.topics.includes(f.topic))
    return false;
  return true;
}

/** A list in an order: its part's own (most recent first), newest published, the shortest left, or A to Z. */
export function orderOf(ord: LibOrder, list: readonly LibEntry[]): LibEntry[] {
  if (ord === 'az')
    return [...list].sort((a, b) => a.title.localeCompare(b.title));
  if (ord === 'new') {
    const at = (entry: LibEntry) =>
      entry.published ? Date.parse(entry.published) : Number.NEGATIVE_INFINITY;
    return [...list].sort((a, b) => at(b) - at(a) || 0);
  }
  if (ord === 'short') {
    const left = (entry: LibEntry) => entry.minutes ?? Number.POSITIVE_INFINITY;
    return [...list].sort((a, b) => left(a) - left(b));
  }
  return [...list];
}

/** What a part shows: filtered and ordered where the library has its filters. */
export function refine(
  list: readonly LibEntry[],
  f: LibFilters,
  has: boolean
): LibEntry[] {
  return has
    ? orderOf(
        f.ord,
        list.filter((entry) => passes(entry, f))
      )
    : [...list];
}

export interface LibChoice<T> {
  value: T;
  count: number;
  pressed: boolean;
}

export interface LibGroups {
  /** All, then each kind held; none with one kind. */
  kind: LibChoice<LibKind | null>[];
  /** All topics, then each topic held, in the curator's order; none with one. */
  topic: LibChoice<string | null>[];
  ord: LibChoice<LibOrder>[];
}

/** The filter groups over what they look through (the part you are on, or everything). */
export function libGroups(
  scope: readonly LibEntry[],
  f: LibFilters,
  topicOrder: readonly string[]
): LibGroups {
  const kinds = LIB_KINDS.filter((kind) =>
    scope.some((entry) => entry.kind === kind)
  );
  const kind: LibChoice<LibKind | null>[] =
    kinds.length > 1
      ? [
          {
            value: null,
            count: scope.filter((e) => passes(e, f, 'kind')).length,
            pressed: !f.kind,
          },
          ...kinds.map((value) => ({
            value,
            count: scope.filter((e) => e.kind === value && passes(e, f, 'kind'))
              .length,
            pressed: f.kind === value,
          })),
        ]
      : [];

  const held = new Set(scope.flatMap((entry) => entry.topics));
  const topics = [
    ...topicOrder.filter((slug) => held.has(slug)),
    ...[...held].filter((slug) => !topicOrder.includes(slug)),
  ];
  const topic: LibChoice<string | null>[] =
    topics.length > 1
      ? [
          {
            value: null,
            count: scope.filter((e) => passes(e, f, 'topic')).length,
            pressed: !f.topic,
          },
          ...topics.map((value) => ({
            value,
            count: scope.filter(
              (e) => e.topics.includes(value) && passes(e, f, 'topic')
            ).length,
            pressed: f.topic === value,
          })),
        ]
      : [];

  const ord = LIB_ORDERS.map((value) => ({
    value,
    count: 0,
    pressed: f.ord === value,
  }));
  return { kind, topic, ord };
}

// ── Words ─────────────────────────────────────────────────────────────────

export const PART_NAME: Record<LibPart, () => string> = {
  progress: m.yl_part_progress,
  portals: m.yl_part_portals,
  saved: m.yl_part_saved,
  bought: m.yl_part_bought,
  finished: m.yl_part_finished,
  history: m.yl_part_history,
};

/** The row's and the bar's shorter names ("Portals"). */
export const PART_SHORT: Record<LibPart, () => string> = {
  ...PART_NAME,
  portals: m.yl_short_portals,
};

const PART_NONE: Record<LibPart, () => string> = {
  progress: m.yl_none_progress,
  portals: m.yl_none_portals,
  saved: m.yl_none_saved,
  bought: m.yl_none_bought,
  finished: m.yl_none_finished,
  history: m.yl_none_history,
};

export const PART_EMPTY: Record<LibPart, () => string> = {
  progress: m.yl_empty_progress,
  portals: m.yl_empty_portals,
  saved: m.yl_empty_saved,
  bought: m.yl_empty_bought,
  finished: m.yl_empty_finished,
  history: m.yl_empty_history,
};

/** "Recent" means the part's own: last played, last walked, last saved. */
export const ORDER_WORD: Record<LibOrder, (part: LibPart | null) => string> = {
  recent: (part) =>
    part
      ? {
          progress: m.yl_order_progress,
          portals: m.yl_order_portals,
          saved: m.yl_order_saved,
          bought: m.yl_order_bought,
          finished: m.yl_order_finished,
          history: m.yl_order_history,
        }[part]()
      : m.yl_order_recent(),
  new: () => m.yl_order_new(),
  short: () => m.yl_order_short(),
  az: () => m.yl_order_az(),
};

export const KIND_ONE: Record<LibKind, () => string> = {
  video: m.search_kind_one_video,
  audio: m.search_kind_one_audio,
  written: m.search_kind_one_written,
  portal: m.search_kind_one_portal,
};

export const KIND_MANY: Record<LibKind, () => string> = {
  video: m.search_kind_videos,
  audio: m.search_kind_recordings,
  written: m.search_kind_articles,
  portal: m.search_kind_portals,
};

const KIND_SAID: Record<LibKind, () => string> = {
  video: m.yl_said_video,
  audio: m.yl_said_audio,
  written: m.yl_said_written,
  portal: m.yl_said_portal,
};

export const thingsWord = (count: number): string =>
  count === 1 ? m.yl_things_one() : m.yl_things({ count: String(count) });

/** The head's line: "4 in progress, 1 portal, 1 bought, 6 finished." */
export function headLine(parts: LibParts): string {
  const n = (part: LibPart) => parts[part].length;
  const bits = [
    n('progress') > 0 && m.yl_head_progress({ count: String(n('progress')) }),
    n('portals') > 0 &&
      (n('portals') === 1
        ? m.yl_head_portals_one()
        : m.yl_head_portals({ count: String(n('portals')) })),
    n('saved') > 0 && m.yl_head_saved({ count: String(n('saved')) }),
    n('bought') > 0 && m.yl_head_bought({ count: String(n('bought')) }),
    n('finished') > 0 && m.yl_head_finished({ count: String(n('finished')) }),
  ].filter((bit): bit is string => typeof bit === 'string');
  if (bits.length === 0) return m.yl_head_none();
  const line = bits.join(', ');
  return `${line.charAt(0).toLocaleUpperCase()}${line.slice(1)}.`;
}

/** A part's own page: "4 things." or what it says with none. */
export function partLine(parts: LibParts, part: LibPart): string {
  const n = parts[part].length;
  return n > 0 ? m.yl_part_line({ things: thingsWord(n) }) : PART_NONE[part]();
}

/** The parts you hold none of (History aside), for "Not here yet". */
export function notYetOf(
  parts: LibParts,
  known: ReadonlySet<LibPart>
): LibPart[] {
  return LIB_PARTS.filter(
    (part) => part !== 'history' && known.has(part) && parts[part].length === 0
  );
}

/** In words, what the filters leave: "videos in Ritual, A to Z". */
export function saidOf(
  f: LibFilters,
  topicName: (slug: string) => string | null
): string {
  const what = [
    f.kind && KIND_SAID[f.kind](),
    f.topic && m.yl_said_in({ topic: topicName(f.topic) ?? f.topic }),
  ]
    .filter((bit): bit is string => typeof bit === 'string')
    .join(' ');
  const order =
    f.ord === 'new'
      ? m.yl_said_new()
      : f.ord === 'short'
        ? m.yl_said_short()
        : f.ord === 'az'
          ? m.yl_said_az()
          : '';
  return [what, order].filter(Boolean).join(', ');
}

export type LibWhen = 'week' | 'lastWeek' | 'earlier';

/** On a part's own page, rows sit under a stretch of time, as Photos and Mail group. */
export function whenOf(iso: string | null, now: number): LibWhen | null {
  if (!iso) return null;
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return null;
  const days = (now - at) / 86_400_000;
  if (days < 7) return 'week';
  if (days < 14) return 'lastWeek';
  return 'earlier';
}

export const WHEN_WORD: Record<LibWhen, () => string> = {
  week: m.yl_when_week,
  lastWeek: m.yl_when_last_week,
  earlier: m.yl_when_earlier,
};

/** The parts whose rows are grouped by time on their own page (in their own order). */
export const GROUPED: ReadonlySet<LibPart> = new Set<LibPart>([
  'progress',
  'finished',
  'history',
]);
