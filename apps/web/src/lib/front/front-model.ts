/**
 * The Front: the page that sells an org (Org Home epic 12, Codex-4mxee.12.1;
 * prototype H round F1, `home/kit/front.js`). PURE: everything the page
 * draws is decided here, from the org's own data and its settings, so the
 * blocks only lay it out, and the head reads the same plan as the page.
 *
 * THE PROTOTYPE IS THE INSTRUCTION. Every rule, word and bound is H's, ported
 * function for function (each keeps H's name): the eight blocks in their set
 * order (focus bends it once), each block's rule (always, when there is
 * something, the org's choice), the bounds (`frames`, `TOP_BACK`: no frame
 * without something to frame, no world in Letter), the lead's fallbacks.
 *
 * NOTHING PERSONAL. Nothing here reads who is looking: the same model for
 * every visitor and for someone signed in but new here (D2's first rule), so
 * one copy of the page can serve them all (epic 13).
 */
import {
  DEFAULT_FOCUS,
  DEFAULT_FRONT_LOOK,
  FOCUS_KEY,
  FOCUSES,
  type Focus,
  FRONT_LAYOUTS,
  FRONT_LOOK_DEFAULTS,
  FRONT_LOOKS,
  type FrontLayoutKey,
  type FrontLook,
  LEAD_FOR,
  LEAD_KEY,
  LEADS,
  type Lead,
  type StoredFront,
} from '@codex/validation/pure';
import * as m from '$paraglide/messages';
import { enoughToCount } from './enough';

// ── The data the Front is drawn from (mapped from the API in front-data) ──

export type PieceKind = 'video' | 'audio' | 'article';
/** What a visitor can do with a piece: H's `p.access`. */
export type PieceAccess = 'free' | 'followers' | 'members' | 'paid' | 'closed';

export interface FrontImage {
  src: string;
  w: number;
  h: number;
  /** Its stored widths, when it has more than one (the org's own picture). */
  srcset?: string;
}

export interface FrontPiece {
  id: string;
  slug: string;
  title: string;
  kind: PieceKind;
  image: FrontImage | null;
  /** Its length in seconds (an article's reading time). */
  seconds: number | null;
  by: string | null;
  topic: string | null;
  access: PieceAccess;
  priceCents: number | null;
  /** Has a 30-second preview to play (a video or recording). */
  preview: boolean;
  publishedAt: string | null;
  desc: string | null;
}

export interface FrontPortal {
  id: string;
  slug: string;
  title: string;
  desc: string | null;
  image: FrontImage | null;
  stages: number;
  /** Its live stages by name, in order: sent for the lead portal only (H `p.stages`). */
  stageNames?: readonly string[];
  practices: number;
  /** One-off price in pence; null: it is not sold by itself. */
  priceCents: number | null;
  /** A plan includes it. Only then is it "with membership". */
  onPlan: boolean;
  featured: boolean;
}

export interface FrontTopic {
  id: string;
  name: string;
  slug: string;
  blurb: string | null;
  image: FrontImage | null;
  count: number;
}

export interface FrontPerson {
  id: string;
  name: string;
  first: string;
  username: string | null;
  image: FrontImage | null;
  /** What they do: the bio's first sentence, cut at 60 (D2 block 7). */
  craft: string | null;
  /** Their own words, whole: a one-person org's letter when it wrote no note. */
  bio: string | null;
  count: number;
}

export interface FrontPlans {
  monthlyCents: number;
  yearlyCents: number | null;
}

/** The counts the first screen's facts and the depth read (H `c.counts`). */
export interface FrontCounts {
  pieces: number;
  films: number;
  recordings: number;
  essays: number;
  portals: number;
  people: number;
  hours: number;
}

export interface FrontSettings extends StoredFront {
  focus: Focus;
  lead: Lead;
}

// ── Settings ──────────────────────────────────────────────────────────────

/** What the org mainly makes and what its Front opens with, from its token overrides. */
export function focusAndLead(overrides: Readonly<Record<string, unknown>>): {
  focus: Focus;
  lead: Lead;
} {
  const rawFocus = overrides[FOCUS_KEY];
  const focus = (FOCUSES as readonly string[]).includes(String(rawFocus))
    ? (rawFocus as Focus)
    : DEFAULT_FOCUS;
  const rawLead = overrides[LEAD_KEY];
  const lead = (LEADS as readonly string[]).includes(String(rawLead))
    ? (rawLead as Lead)
    : LEAD_FOR[focus];
  return { focus, lead };
}

export const lookOf = (s: Pick<StoredFront, 'look'>): FrontLook =>
  s.look && (FRONT_LOOKS as readonly string[]).includes(s.look)
    ? s.look
    : DEFAULT_FRONT_LOOK;

/** A block's layout: the org's pick, else its look's own (H `L`). */
export function layoutOf<K extends FrontLayoutKey>(
  s: FrontSettings,
  key: K
): (typeof FRONT_LAYOUTS)[K][number] {
  const picked = s.layouts?.[key];
  const allowed = FRONT_LAYOUTS[key] as readonly string[];
  if (picked && allowed.includes(picked)) {
    return picked as (typeof FRONT_LAYOUTS)[K][number];
  }
  return FRONT_LOOK_DEFAULTS[lookOf(s)][
    key
  ] as (typeof FRONT_LAYOUTS)[K][number];
}

// ── Words ────────────────────────────────────────────────────────────────

/** Pounds as H writes them: £6, £4.99, £1,200. */
export function gbp(pence: number): string {
  return `£${(pence / 100)
    .toFixed(2)
    .replace(/\.00$/, '')
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

const SPELLED = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];
/** A count as words up to twelve, then figures (H `S.spelled`). */
export const spelled = (n: number): string => SPELLED[n] ?? String(n);
export const cap = (s: string): string =>
  s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
/** "a, b and c" (H `S.list`). */
function list(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}
/** "1 stage", "4 stages" (H `N`). */
export const n = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

/** A piece's length as H writes it: "14 min", "9 min read". */
export function lengthOf(p: Pick<FrontPiece, 'kind' | 'seconds'>): string {
  if (!p.seconds) return '';
  const min = Math.max(1, Math.round(p.seconds / 60));
  return p.kind === 'article'
    ? m.card_meta_read_minutes({ minutes: min })
    : m.card_meta_minutes({ minutes: min });
}

/**
 * A text that grows steps down a size, by its length and its longest word,
 * so a long word never breaks in the middle at 320 (H `lenStep`).
 */
export function lenStep(
  s: string | null | undefined,
  kind: 'display' | 'line' = 'display'
): 's' | 'm' | 'l' {
  const t = String(s ?? '');
  const word = Math.max(0, ...t.split(/\s+/).map((w) => w.length));
  const [m, l, wm, wl] =
    kind === 'display' ? [30, 52, 10, 13] : [90, 120, 16, 20];
  if (t.length > l || word > wl) return 'l';
  if (t.length > m || word > wm) return 'm';
  return 's';
}

// ── What a visitor sees of the catalogue ─────────────────────────────────

/** H `visitorState`: the same for everyone not inside. */
const visitorState = (p: Pick<FrontPiece, 'access'>) =>
  p.access === 'free' || p.access === 'followers'
    ? 'join'
    : p.access === 'members'
      ? 'member'
      : 'buy';

/** The newest first (H `c.newest`). */
export function newest<T extends Pick<FrontPiece, 'publishedAt'>>(
  pieces: readonly T[]
): T[] {
  return [...pieces].sort((a, b) =>
    (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')
  );
}

/**
 * What the offer reads of every piece the Front read (H `counts`), as two
 * numbers: only the pieces it draws are sent to the page (`drawnPieces`,
 * front.pageDataKb), so the sums are made where every piece is at hand.
 */
export interface FrontCatalogue {
  /** The pieces that open on joining (H `visitorState` 'join'). */
  joinCount: number;
  /** The cheapest piece sold on its own, in pence; null: none is. */
  cheapestCents: number | null;
}

export function catalogueOf(pieces: readonly FrontPiece[]): FrontCatalogue {
  const prices = pieces
    .filter((p) => p.access === 'paid' && p.priceCents != null)
    .map((p) => p.priceCents as number);
  return {
    joinCount: pieces.filter((p) => visitorState(p) === 'join').length,
    cheapestCents: prices.length ? Math.min(...prices) : null,
  };
}

/** The counts the offer reads (H `counts`). */
export function offerCounts(
  catalogue: FrontCatalogue,
  portals: readonly FrontPortal[],
  plans: FrontPlans | null
): { joinCount: number; cheapest: number | null; memberPortals: number } {
  const singles = [
    ...(catalogue.cheapestCents != null ? [catalogue.cheapestCents] : []),
    ...portals
      .filter((p) => p.priceCents != null)
      .map((p) => p.priceCents as number),
  ];
  return {
    joinCount: catalogue.joinCount,
    cheapest: singles.length ? Math.min(...singles) : null,
    memberPortals: plans
      ? portals.filter((p) => p.priceCents == null && p.onPlan).length
      : 0,
  };
}

/** "Videos, recordings, articles and guided portals" (H `kindsLine`). */
export function kindsLine(
  counts: FrontCounts,
  hasPortals: boolean,
  focus: Focus
): string {
  const parts = (
    [
      [counts.films, 'videos'],
      [counts.recordings, 'recordings'],
      [counts.essays, 'articles'],
    ] as const
  )
    .filter(([count]) => count > 0)
    .slice()
    .sort((a, b) => b[0] - a[0])
    .map(([, word]) => word as string);
  if (hasPortals) {
    if (focus === 'portals') parts.unshift('guided portals');
    else parts.push('guided portals');
  }
  return parts.length ? cap(list(parts)) : '';
}

export interface Fact {
  n: number;
  words: string;
  /** The hours wait for a wider screen. */
  hours?: true;
}

/** The first screen's facts, once there is enough to count (H `factsOf`). */
export function factsOf(counts: FrontCounts): Fact[] {
  if (!enoughToCount(counts.pieces)) return [];
  const facts: Fact[] = [{ n: counts.pieces, words: 'pieces' }];
  if (counts.portals > 0) {
    facts.push({
      n: counts.portals,
      words: counts.portals === 1 ? 'guided portal' : 'guided portals',
    });
  }
  if (counts.people > 1)
    facts.push({ n: counts.people, words: 'people making them' });
  facts.push({
    n: counts.hours,
    words:
      counts.hours === 1
        ? 'hour to watch and listen'
        : 'hours to watch and listen',
    hours: true,
  });
  return facts;
}

/** The one ask's words (H `askWords`). */
export function askWords(s: FrontSettings): string {
  if (s.cta === 'own' && s.ctaWords) return s.ctaWords;
  if (s.cta === 'start') {
    return (
      {
        watch: 'Start watching free',
        listen: 'Start listening free',
        read: 'Start reading free',
      }[s.focus as 'watch' | 'listen' | 'read'] ?? 'Start free'
    );
  }
  return 'Join free';
}

// ── What leads the first screen ──────────────────────────────────────────

const FOCUS_KIND: Partial<Record<Focus, PieceKind>> = {
  watch: 'video',
  listen: 'audio',
  read: 'article',
};

/** The newest free piece with a picture, of the focus's kind first (H `leadPiece`). */
export function leadPiece(
  pieces: readonly FrontPiece[],
  focus: Focus
): FrontPiece | null {
  const kind = FOCUS_KIND[focus];
  const free = newest(pieces).filter((p) => p.access === 'free');
  return (
    free.find((p) => p.image && (!kind || p.kind === kind)) ??
    free.find((p) => p.image) ??
    free[0] ??
    null
  );
}

export interface LeadData {
  pieces: readonly FrontPiece[];
  portals: readonly FrontPortal[];
  topics: readonly FrontTopic[] | null;
  people: readonly FrontPerson[] | null;
}

/** The flagship: the featured portal, else the first (H `c.flagship`). */
export const flagshipOf = (
  portals: readonly FrontPortal[]
): FrontPortal | null => portals.find((p) => p.featured) ?? portals[0] ?? null;

/**
 * What the first screen opens with: the org's lead when it has what that lead
 * needs, else the idea (H `leadOf`). The subjects and the person are read
 * from streamed lists, so they need them on the first HTML: unread, they fall
 * back too, and the first screen never waits on them.
 */
export function leadOf(s: FrontSettings, d: LeadData): Lead {
  const ok: Record<Lead, boolean> = {
    idea: true,
    work: leadPiece(d.pieces, s.focus) !== null,
    portal: d.portals.length > 0,
    subjects: (d.topics ?? []).filter((t) => t.image).length >= 3,
    person: (d.people ?? []).length > 0,
  };
  return ok[s.lead] ? s.lead : 'idea';
}

// ── What stands behind (or beside) the words ─────────────────────────────

export type MediaKind = 'world' | 'picture' | 'film' | 'none';
export interface Media {
  kind: MediaKind;
  pic?: FrontImage & { alt: string };
  cap?: string;
}

/** A frame beside the words needs something to frame (H `frames`). */
export const frames = (media: MediaKind): boolean =>
  media === 'picture' || media === 'film';
/** Where a look's first screen goes when "beside" has nothing to frame (H `TOP_BACK`). */
export const TOP_BACK: Record<FrontLook, 'centre' | 'low'> = {
  world: 'centre',
  stage: 'low',
  letter: 'centre',
};

export interface MediaData {
  /** The org's own picture (the Front's upload), or null. */
  picture: (FrontImage & { alt: string }) | null;
  /** The org's film, with its length ("0:29"), or null. */
  film: { length: string; poster: FrontImage | null } | null;
  lead: Lead;
  leadPiece: FrontPiece | null;
  flagship: FrontPortal | null;
  person: FrontPerson | null;
}

/**
 * The picture or film behind (or beside) the words, with its fallbacks:
 * film needs a film, a picture a picture. The world is always there
 * (H `mediaOf`).
 */
export function mediaOf(s: FrontSettings, d: MediaData): Media {
  const look = lookOf(s);
  const asked = layoutOf(s, 'media');
  const want = look === 'letter' && asked === 'world' ? 'picture' : asked;
  const orgPic = d.picture;
  // The lead's own picture, named for what it is.
  const ownPic =
    d.lead === 'work' && d.leadPiece?.image
      ? { ...d.leadPiece.image, alt: `From ${d.leadPiece.title}` }
      : d.lead === 'portal' && d.flagship?.image
        ? { ...d.flagship.image, alt: `The cover of ${d.flagship.title}` }
        : d.lead === 'person' && d.person?.image
          ? { ...d.person.image, alt: d.person.name }
          : null;
  const picture = ownPic ?? orgPic;
  const filmFrame =
    orgPic ?? (d.film?.poster ? { ...d.film.poster, alt: '' } : null);
  if (want === 'film' && d.film && filmFrame) {
    return {
      kind: 'film',
      pic: filmFrame,
      cap: `From our film, ${d.film.length}`,
    };
  }
  if ((want === 'picture' || want === 'film') && picture) {
    return { kind: 'picture', pic: picture };
  }
  if (want === 'none' || look === 'letter') return { kind: 'none' };
  return { kind: 'world' };
}

export interface TopPlan {
  media: Media;
  layout: 'centre' | 'low' | 'side';
  /** The ground fills the first screen behind the words. */
  full: boolean;
  /** The world's poster paints first (the head preloads it). */
  poster: boolean;
  /** The first screen stands on a dark ground. */
  dark: boolean;
}

/** The first screen's plan, shared by the page and the head (H `topPlan`). */
export function topPlan(s: FrontSettings, d: MediaData): TopPlan {
  const look = lookOf(s);
  const media = mediaOf(s, d);
  const asked = layoutOf(s, 'top');
  const layout =
    asked === 'side' && !frames(media.kind) ? TOP_BACK[look] : asked;
  const full = look !== 'letter' && layout !== 'side' && media.kind !== 'none';
  return {
    media,
    layout,
    full,
    poster: full ? media.kind === 'world' : look === 'world',
    // World keeps its ground in both themes, as a portal's film ground does.
    dark: look === 'world' || full,
  };
}

// ── The blocks between ───────────────────────────────────────────────────

/** How many pieces the taste shows (H `tasteList`). */
const TASTE = 4;

/** The free pieces in the taste's order: newest first, those with a picture before those without. */
const tasteOrder = (pieces: readonly FrontPiece[]): FrontPiece[] =>
  newest(pieces)
    .filter((p) => p.access === 'free')
    .sort((a, b) => Number(!!b.image) - Number(!!a.image));

/** The free pieces the taste shows, not the one the first screen leads with (H `tasteList`). */
export function tasteList(
  pieces: readonly FrontPiece[],
  lead: Lead,
  lp: FrontPiece | null
): FrontPiece[] {
  const skip = lead === 'work' ? lp?.id : null;
  return tasteOrder(pieces)
    .filter((p) => p.id !== skip)
    .slice(0, TASTE);
}

/**
 * The pieces the Front can draw, newest first (front.pageDataKb): the
 * taste's first five (its four, and the one after them for when the lead
 * piece is among them) and the lead piece of each focus asked. `leadPiece`
 * and `tasteList` pick the same from these as from every piece read: both
 * pick from the head of the same order, which a subset that keeps that head
 * does not change. The visitor's page asks its own focus; the studio's
 * preview asks every focus, as a focus not saved yet must draw at once.
 */
export function drawnPieces(
  pieces: readonly FrontPiece[],
  focuses: readonly Focus[]
): FrontPiece[] {
  const keep = new Set(
    tasteOrder(pieces)
      .slice(0, TASTE + 1)
      .map((p) => p.id)
  );
  for (const focus of focuses) {
    const lead = leadPiece(pieces, focus);
    if (lead) keep.add(lead.id);
  }
  return newest(pieces).filter((p) => keep.has(p.id));
}

/**
 * An org with one piece has no depth to show yet: its one piece is what is
 * inside, so "Show the depth" folds into the taste (H `folds`).
 */
export const folds = (
  counts: FrontCounts,
  taste: readonly FrontPiece[]
): boolean => counts.pieces <= 1 && taste.length > 0;

/** "Included with membership", "£45 to own" (H `priceOf`). */
export function priceOf(p: FrontPortal, hasPlans: boolean): string {
  if (p.priceCents != null) return `${gbp(p.priceCents)} to own`;
  return hasPlans && p.onPlan ? 'Included with membership' : '';
}

export interface Way {
  key: 'free' | 'one' | 'member';
  price: string;
  small?: string;
  name: string;
  text: string;
}

/** Up to three ways in, with prices in pounds (H `offer`). No trial: it waits for the trials work. */
export function waysOf(
  counts: FrontCounts,
  hasPortals: boolean,
  v: ReturnType<typeof offerCounts>,
  plans: FrontPlans | null
): Way[] {
  const ways: Way[] = [
    {
      key: 'free',
      price: 'Free',
      name: 'Join',
      text: `${cap(spelled(v.joinCount))} ${v.joinCount === 1 ? 'piece' : 'pieces'} to play, your own library, and word when new work lands.`,
    },
  ];
  if (v.cheapest != null) {
    ways.push({
      key: 'one',
      price: `From ${gbp(v.cheapest)}`,
      name: 'Buy one thing',
      text: `Single ${counts.films ? 'videos, ' : ''}recordings${hasPortals ? ' and guided portals' : ''}. Yours to keep.`,
    });
  }
  if (plans) {
    const saving =
      plans.yearlyCents != null && plans.monthlyCents > 0
        ? Math.round((1 - plans.yearlyCents / (plans.monthlyCents * 12)) * 100)
        : 0;
    ways.push({
      key: 'member',
      price: `${gbp(plans.monthlyCents)} a month`,
      small:
        plans.yearlyCents != null
          ? `or ${gbp(plans.yearlyCents)} a year${saving > 0 ? `, saving ${saving}%` : ''}`
          : undefined,
      name: 'Become a member',
      text: v.memberPortals
        ? "Everything in the library, and the members' portals."
        : 'Everything in the library, and whatever is made next.',
    });
  }
  return ways;
}

/** The ways in's title and line (H `offer`). */
export function waysHead(ways: readonly Way[]): { title: string; sub: string } {
  return {
    title:
      ways.length === 1 ? 'The way in' : `${cap(spelled(ways.length))} ways in`,
    sub:
      ways.length === 1
        ? 'Free, and more on the way.'
        : 'Start free. Go further when it has earned it.',
  };
}

/** The bio's first sentence, cut at 60: what they do, until they write their own (D2 block 7). */
export function craftOf(bio: string | null | undefined): string | null {
  const text = (bio ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const first = text.split(/(?<=[.!?])\s/)[0] ?? text;
  const cut = first.length > 60 ? `${first.slice(0, 59).trimEnd()}…` : first;
  return cut.replace(/[.!?]$/, '');
}

/** The block order (H `frontPage`): focus bends it once, a portals-first org's portal before the taste. */
export function blockOrder(
  focus: Focus,
  lead: Lead
): ('taste' | 'portal' | 'inside' | 'who' | 'proof' | 'offer')[] {
  const portalsFirst = focus === 'portals' && lead !== 'portal';
  return [
    ...(portalsFirst
      ? (['portal', 'taste'] as const)
      : (['taste', 'portal'] as const)),
    'inside',
    'who',
    'proof',
    'offer',
  ];
}
