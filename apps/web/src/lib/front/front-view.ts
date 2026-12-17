/**
 * The Front, decided (Codex-4mxee.12.1; prototype H `frontPage`): from the
 * org's awaited data and its settings, everything the first screen and the
 * blocks draw, so each block only lays it out and the head reads the same
 * plan. PURE; `front-model` holds H's rules one by one, this composes them.
 *
 * WHAT IS AWAITED. The first screen, the taste, the portal, the offer and the
 * close are decided here from data the load awaits (Shell + Stream: they are
 * the page's structure and its SEO). The subjects and the people stream, and
 * their blocks decide for themselves when they land (`insideOf`, `whoOf`).
 * The one exception is a first screen led by the subjects or a person: the
 * load awaits that one list, so the lead never changes after the first paint.
 *
 * NOTHING PERSONAL: the same answer for every visitor (D2's first rule).
 */
import type { FrontLook, Lead } from '@codex/validation';
import {
  askWords,
  blockOrder,
  cap,
  type FrontCatalogue,
  type FrontCounts,
  type FrontImage,
  type FrontPerson,
  type FrontPiece,
  type FrontPlans,
  type FrontPortal,
  type FrontSettings,
  type FrontTopic,
  factsOf,
  flagshipOf,
  folds,
  kindsLine,
  layoutOf,
  leadOf,
  leadPiece,
  lookOf,
  type MediaData,
  n,
  offerCounts,
  priceOf,
  spelled,
  type TopPlan,
  tasteList,
  topPlan,
  type Way,
  waysHead,
  waysOf,
} from './front-model';

export interface FrontFilm {
  title: string;
  /** "0:29". */
  length: string;
  poster: FrontImage | null;
}

export interface FrontInput {
  name: string;
  /** The org's line under its name (its description). */
  line: string;
  settings: FrontSettings;
  /** The pieces it draws, newest first (`drawnPieces`): not the catalogue. */
  pieces: readonly FrontPiece[];
  /** What the offer reads of every piece read (`catalogueOf`). */
  catalogue: FrontCatalogue;
  portals: readonly FrontPortal[];
  counts: FrontCounts;
  plans: FrontPlans | null;
  /** The org's own picture, with its words. */
  picture: (FrontImage & { alt: string }) | null;
  film: FrontFilm | null;
  /** Awaited only when the first screen leads with them; else null. */
  leadTopics: readonly FrontTopic[] | null;
  leadPeople: readonly FrontPerson[] | null;
}

export type Feature =
  | { kind: 'work'; piece: FrontPiece }
  | { kind: 'portal'; portal: FrontPortal }
  | { kind: 'subjects'; topics: FrontTopic[] }
  | null;

export interface TopView {
  plan: TopPlan;
  headline: string;
  line: string;
  /** The small line over the headline: who, or what is made here. */
  by: FrontPerson | null;
  kinds: string;
  /** "Watch our film, 0:29": only when the lead brings no thing of its own. */
  film: FrontFilm | null;
  metaNew: string;
  metaSigned: string;
  facts: ReturnType<typeof factsOf>;
  feature: Feature;
}

export interface TasteView {
  list: FrontPiece[];
  /** 'list' with one piece, whatever was asked (H). */
  layout: 'row' | 'lead' | 'list';
  /** A listening org's covers are square. */
  square: boolean;
  /** One piece in all: the taste takes the `#inside` anchor. */
  fold: boolean;
  title: string;
  sub: string;
}

export interface PortalView {
  /** The flagship's panel, or null when the first screen already leads with it. */
  flagship: FrontPortal | null;
  layout: 'window' | 'plate' | 'billboard';
  price: string;
  others: FrontPortal[];
  /** The shelf's own heading. */
  shelfTitle: string;
  /** With the first screen on the flagship, the block's own head. */
  head: { title: string; sub: string } | null;
  /** More than four: "All N portals". */
  all: number | null;
}

export interface OfferView {
  ways: Way[];
  layout: 'steps' | 'table';
  title: string;
  sub: string;
  /** Anything for sale on its own (the "See what is for sale" link). */
  hasSingles: boolean;
}

export interface CloseView {
  layout: 'ground' | 'plain';
  /** The close stands on a ground (World's world, or the first screen's picture). */
  onGround: boolean;
  ground: 'world' | 'picture' | null;
}

export interface FrontView {
  look: FrontLook;
  lead: Lead;
  focus: FrontSettings['focus'];
  ask: string;
  /** The bar sits on a dark ground (World and Stage's first screen). */
  barDark: boolean;
  top: TopView;
  taste: TasteView | null;
  portal: PortalView | null;
  offer: OfferView;
  close: CloseView;
  order: ReturnType<typeof blockOrder>;
  /** One piece in all: "What is inside" folds into the taste. */
  folds: boolean;
  joinCount: number;
}

/** A film's length as H writes it, "0:29", "1:04:10". */
export function clock(seconds: number | null | undefined): string {
  const s = Math.max(0, Math.round(seconds ?? 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** The first screen's media inputs, for the page and the head alike. */
export function mediaData(i: FrontInput, lead: Lead): MediaData {
  return {
    picture: i.picture,
    film: i.film ? { length: i.film.length, poster: i.film.poster } : null,
    lead,
    leadPiece: leadPiece(i.pieces, i.settings.focus),
    flagship: flagshipOf(i.portals),
    person: i.leadPeople?.[0] ?? null,
  };
}

export function frontView(i: FrontInput): FrontView {
  const s = i.settings;
  const look = lookOf(s);
  const lead = leadOf(s, {
    pieces: i.pieces,
    portals: i.portals,
    topics: i.leadTopics,
    people: i.leadPeople,
  });
  const v = offerCounts(i.catalogue, i.portals, i.plans);
  const md = mediaData(i, lead);
  const plan = topPlan(s, md);
  const person = lead === 'person' ? (i.leadPeople?.[0] ?? null) : null;
  const note = s.note ?? [];
  const headline = s.say || (person && note[0]) || i.name;
  const line = s.line || (person && note[1]) || i.line;
  const one = v.joinCount === 1;

  const feature: Feature =
    lead === 'work' && md.leadPiece
      ? { kind: 'work', piece: md.leadPiece }
      : lead === 'portal' && md.flagship
        ? { kind: 'portal', portal: md.flagship }
        : lead === 'subjects'
          ? {
              kind: 'subjects',
              topics: (i.leadTopics ?? []).filter((t) => t.image).slice(0, 3),
            }
          : null;

  const top: TopView = {
    plan,
    headline,
    line,
    by: person,
    kinds: person ? '' : kindsLine(i.counts, i.portals.length > 0, s.focus),
    film: lead === 'work' || lead === 'portal' ? null : i.film,
    metaNew: `Free to join. ${cap(spelled(v.joinCount))} ${one ? 'piece opens' : 'pieces open'} straight away. No card.`,
    metaSigned: `You are signed in. Follow, and ${spelled(v.joinCount)} ${one ? 'piece opens' : 'pieces open'} straight away.`,
    facts: factsOf(i.counts),
    feature,
  };

  // ── The taste ──
  const list = tasteList(i.pieces, lead, md.leadPiece);
  const fold = folds(i.counts, list);
  const asked = layoutOf(s, 'taste');
  const taste: TasteView | null = list.length
    ? {
        list,
        layout:
          list.length === 1 || asked === 'list'
            ? 'list'
            : asked === 'lead' && list.length >= 3
              ? 'lead'
              : 'row',
        square: s.focus === 'listen',
        fold,
        title: list.length === 1 ? 'Start with this' : 'Start with these',
        // A preview is promised only when every piece here has one: an
        // article has none to play (owner, 2026-12-17; H says it always).
        sub: fold
          ? 'Free once you join. One piece so far, and more on the way.'
          : !list.every((p) => p.preview)
            ? 'Free once you join.'
            : list.length === 1
              ? 'Free once you join. It has a short preview you can play now.'
              : 'Free once you join. Each has a short preview you can play now.',
      }
    : null;

  // ── The portal ──
  let portal: PortalView | null = null;
  const flagship = md.flagship;
  if (flagship) {
    const others = i.portals.filter((p) => p.id !== flagship.id);
    const all = i.portals.length > 4 ? i.portals.length : null;
    if (lead === 'portal') {
      portal = others.length
        ? {
            flagship: null,
            layout: layoutOf(s, 'portal'),
            price: '',
            others,
            shelfTitle:
              others.length === 1
                ? 'Also here'
                : `${cap(spelled(others.length))} more`,
            head: {
              title: others.length === 1 ? 'One more portal' : 'More portals',
              sub: 'Each one a path of practices, stage by stage.',
            },
            all,
          }
        : null;
    } else {
      portal = {
        flagship,
        layout: layoutOf(s, 'portal'),
        price: priceOf(flagship, i.plans !== null),
        others,
        shelfTitle:
          others.length === 1
            ? 'Also here'
            : `${cap(spelled(others.length))} more portals`,
        head: null,
        all,
      };
    }
  }

  // ── The ways in ──
  const ways = waysOf(i.counts, i.portals.length > 0, v, i.plans);
  const offer: OfferView = {
    ways,
    layout: layoutOf(s, 'offer'),
    ...waysHead(ways),
    hasSingles: v.cheapest != null,
  };

  // ── The close ──
  const closeLayout = layoutOf(s, 'close');
  const onGround =
    closeLayout === 'ground' &&
    (look === 'world' || plan.media.kind !== 'none');
  const close: CloseView = {
    layout: closeLayout,
    onGround,
    ground: !onGround
      ? null
      : look === 'world' || plan.media.kind === 'world' || !plan.media.pic
        ? 'world'
        : 'picture',
  };

  return {
    look,
    lead,
    focus: s.focus,
    ask: askWords(s),
    barDark: plan.dark,
    top,
    taste,
    portal,
    offer,
    close,
    order: blockOrder(s.focus, lead),
    folds: fold,
    joinCount: v.joinCount,
  };
}

// ── The streamed blocks ─────────────────────────────────────────────────

export interface InsideView {
  layout: 'doors' | 'index' | 'kinds';
  sub: string;
  topics: FrontTopic[];
  kinds: {
    type: 'video' | 'audio' | 'written' | 'portal';
    count: number;
    words: string;
  }[];
  /** More than six subjects as doors: "All N subjects". */
  more: number | null;
}

/** "What is inside", once the subjects land (null: the read failed). H `inside`. */
export function insideOf(
  topics: readonly FrontTopic[] | null,
  counts: FrontCounts,
  settings: FrontSettings,
  lead: Lead
): InsideView {
  const live = (topics ?? []).filter((t) => t.count > 0);
  const subjects = live.length;
  const k = counts;
  const sub =
    subjects > 1
      ? `${n(k.pieces, 'piece')} across ${spelled(subjects)} subjects.`
      : k.pieces === 1
        ? 'One piece so far, and more on the way.'
        : `${n(k.pieces, 'piece')} so far.`;
  if (subjects < 2) {
    const kinds =
      k.pieces <= 1
        ? []
        : (
            [
              ['video', k.films, 'video', 'videos'],
              ['audio', k.recordings, 'recording', 'recordings'],
              ['written', k.essays, 'article', 'articles'],
              ['portal', k.portals, 'guided portal', 'guided portals'],
            ] as const
          )
            .filter(([, count]) => count > 0)
            .map(([type, count, one, many]) => ({
              type,
              count,
              words: count === 1 ? one : many,
            }));
    return { layout: 'kinds', sub, topics: [], kinds, more: null };
  }
  const layout = lead === 'subjects' ? 'index' : layoutOf(settings, 'inside');
  return {
    layout,
    sub,
    topics: layout === 'doors' ? live.slice(0, 6) : live,
    kinds: [],
    more: layout === 'doors' && subjects > 6 ? subjects : null,
  };
}

export interface WhoView {
  layout: 'faces' | 'letter';
  title: string;
  sub: string;
  people: FrontPerson[];
  /** The letter's words: the org's note, else the first person's bio, its first sentence apart. */
  letter: string[];
}

/** "Who makes this", once the people land; null when off or nobody (H `who`). */
export function whoOf(
  people: readonly FrontPerson[] | null,
  settings: FrontSettings
): WhoView | null {
  if (settings.off?.includes('who') || !people?.length) return null;
  const [first] = people;
  if (!first) return null;
  const note = settings.note?.filter(Boolean) ?? [];
  // Their own words read as H's letter does: one line large, the rest under it.
  const [lead = '', ...more] = (first.bio ?? '').split(/(?<=[.!?])\s+/);
  const letter = note.length ? note : [lead, more.join(' ')].filter(Boolean);
  const asked = people.length === 1 ? 'letter' : layoutOf(settings, 'who');
  // A letter needs words to be one: with none, the faces.
  const layout = asked === 'letter' && letter.length ? 'letter' : 'faces';
  if (layout === 'letter') {
    return {
      layout,
      title: people.length > 1 ? 'Who makes this' : `Made by ${first.first}`,
      sub: '',
      people: [...people],
      letter,
    };
  }
  return {
    layout,
    title: 'The people',
    sub: 'Everyone who makes the work here.',
    people: [...people],
    letter: [],
  };
}

export interface ProofView {
  layout: 'one' | 'three';
  quotes: { text: string; by: string }[];
}

/** "What members say": only the org's own quotes, given with permission (H `proof`). */
export function proofOf(settings: FrontSettings): ProofView | null {
  const quotes = settings.quotes ?? [];
  if (settings.off?.includes('proof') || !quotes.length) return null;
  return {
    layout: layoutOf(settings, 'proof'),
    quotes: quotes.slice(0, 3).map(({ text, by }) => ({ text, by })),
  };
}
