/**
 * A portal's sales page as its chapters (Codex-4mxee.10.2; prototype H rounds
 * P1 to P5: `kit/portalpage.js` chaptersOf, storyChapters, leadOf;
 * `kit/portalstory.js` SECTIONS, ARCS, SHOW, cut; `kit/portalglance.js`
 * glanceChapter, glanceStage, factsOf, CAP_G). PURE.
 *
 * Every chapter is one of the creator's builder sections, read through its
 * own definition (its fields and their limits), in the creator's order:
 *  - the first screen (hero) opens the page and the invite (pricing) closes
 *    it; the creator orders everything between, each type once;
 *  - a chapter with nothing written in it is left out;
 *  - the stages come from the curriculum, one screen each (past six, three to
 *    a screen). A page with no curriculum section still stops on every stage:
 *    they come before the guide, or else before the invite (H's page for a
 *    creator who writes nothing: hero, the stages, the guide, the invite);
 *  - prices come only from the offer.
 * Sections H's page has no chapter for (text, story, gallery, stats, cta and
 * the rest) are not chapters.
 */
import type {
  CourseAccessPath,
  CourseOffer,
  JourneyCourseView,
  JourneyPracticeView,
  JourneyStageView,
  JourneyTestimonialView,
} from '@codex/shared-types';
import {
  stageArc,
  type WorldArc,
} from '$lib/components/ui/PortalWorld/world-model';
import { romanOf } from '$lib/for-you/portal-path';
import type { CourseDisputeHold } from '$lib/journeys/types';
import type { KitSection, SectionTypeId } from '$lib/page-builder/kit';
import { benefitsDefinition } from '$lib/page-builder/kit/blocks/benefits/definition';
import { faqDefinition } from '$lib/page-builder/kit/blocks/faq/definition';
import { heroDefinition } from '$lib/page-builder/kit/blocks/hero/definition';
import { instructorDefinition } from '$lib/page-builder/kit/blocks/instructor/definition';
import { previewDefinition } from '$lib/page-builder/kit/blocks/preview/definition';
import { pricingDefinition } from '$lib/page-builder/kit/blocks/pricing/definition';
import { problemDefinition } from '$lib/page-builder/kit/blocks/problem/definition';
import { testimonialsDefinition } from '$lib/page-builder/kit/blocks/testimonials/definition';
import { voices } from '$lib/page-builder/kit/blocks/testimonials/voices';
import { transformationDefinition } from '$lib/page-builder/kit/blocks/transformation/definition';
import { COPY } from '$lib/page-builder/kit/model/copy';
import { pausedLine } from '$lib/page-builder/kit/model/cta';
import { formatCleanPrice } from '$lib/page-builder/offer-paths';

/** Where a chapter stands in the world's story (its travel is its place). */
export type ChapterArc = Omit<WorldArc, 'travel'>;

/** What a long text or list shows before Read more (H's SHOW, SHOW_G, CAP_G). */
export const SHOW = {
  body: 220,
  lede: 200,
  about: 200,
  quote: 200,
  answer: 220,
  glanceLede: 180,
  glanceQuote: 200,
} as const;
export const CAP = { signs: 3, steps: 3, feel: 4, creds: 3, faq: 4 } as const;
/** Up to six stages each has a screen of its own; past six, three to a screen. */
export const FOLD_AT = 6;
const PER_FOLD = 3;

/** H's story ids for the builder's types (`kit/model/legacy/type-map.ts`). */
const STORY_OF = {
  hero: 'hero',
  problem: 'ache',
  transformation: 'turn',
  curriculum: 'map',
  benefits: 'feel',
  preview: 'reel',
  instructor: 'guide',
  testimonials: 'proof',
  faq: 'faq',
  pricing: 'invite',
} as const satisfies Partial<Record<SectionTypeId, string>>;
type StoryType = (typeof STORY_OF)[keyof typeof STORY_OF];
type ChapterType = Exclude<StoryType, 'hero' | 'map' | 'invite'>;
const isChapterType = (type: StoryType): type is ChapterType =>
  type !== 'hero' && type !== 'map' && type !== 'invite';

/** The small label a visitor sees when the creator leaves it empty (H SECTIONS `over`, else `label`). */
const OVER: Record<ChapterType, string> = {
  ache: 'Where you are',
  turn: 'What changes',
  feel: 'What you will feel',
  reel: 'A look inside',
  guide: 'Who guides you',
  proof: 'What people say',
  faq: 'What it asks of you',
};

/** A chapter's place in the story before the stages, or after them (H ARCS). */
const ARCS: Record<ChapterType, ChapterArc> = {
  ache: { depth: 0.25, dawn: 0, phase: 0.45 },
  turn: { depth: 0.38, dawn: 0, phase: 0.45 },
  feel: { depth: 0.2, dawn: 0.45, phase: 0.5 },
  reel: { depth: 0.3, dawn: 0.3, phase: 0.5 },
  guide: { depth: 0.25, dawn: 0.55, phase: 0.5 },
  proof: { depth: 0.2, dawn: 0.7, phase: 0.5 },
  faq: { depth: 0.15, dawn: 0.8, phase: 0.5 },
};
/** The opening at the surface, the close in the dawn's warmth (H portalworld.js AROUND). */
const AROUND = {
  film: { depth: 0.1, dawn: 0, phase: 0.5 },
  price: { depth: 0.1, dawn: 0.85, phase: 0.5 },
} as const;

/* ── Words ─────────────────────────────────────────────────────────────────── */

/** A length a little long steps down a size (H `lenOf`). */
export type Len = 'l1' | 'l2' | 'l3';
export function lenOf(text: string, a: number, b: number): Len {
  return text.length > b ? 'l3' : text.length > a ? 'l2' : 'l1';
}

/** A text and, past what a calm screen holds, its start (H portalstory.js `cut`). */
export interface LongText {
  text: string;
  /** Its start, shown until Read more; null when it is shown whole. */
  short: string | null;
}
export function cutText(text: string, max: number): LongText {
  if (text.length <= max + 40) return { text, short: null };
  const head = text.slice(0, max + 1);
  const ends = [...head.matchAll(/[.!?][”’"')]*\s/g)];
  const end = ends.length ? ends[ends.length - 1] : null;
  if (end?.index !== undefined && end.index >= max * 0.45) {
    return { text, short: text.slice(0, end.index + end[0].length).trim() };
  }
  return {
    text,
    short: `${text.slice(0, head.lastIndexOf(' ')).replace(/[,;:.]$/, '')}…`,
  };
}
const longOf = (text: string | undefined, max: number): LongText | null =>
  text?.trim() ? cutText(text.trim(), max) : null;

const WORDS = [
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
];
/** "two", "eleven", then figures (H `count`). */
export const countWord = (k: number): string => WORDS[k] ?? String(k);
const plural = (k: number, one: string, many = `${one}s`) =>
  `${k} ${k === 1 ? one : many}`;
/** H portal.js `hours`: "40 min", "2 h", "2 h 18 min". */
export function hours(min: number): string {
  if (min < 60) return `${min} min`;
  const rest = min % 60;
  return `${Math.floor(min / 60)} h${rest ? ` ${rest} min` : ''}`;
}
const minutesOf = (seconds: number | null | undefined) =>
  seconds ? Math.max(1, Math.round(seconds / 60)) : 0;
const KIND_WORD = {
  audio: 'Recording',
  video: 'Video',
  written: 'Article',
} as const;
const KINDS_WORD = {
  audio: 'recordings',
  video: 'videos',
  written: 'readings',
} as const;
/** "Recording · 12 min" (H `kindLen`). */
export function kindLen(
  practice: Pick<JourneyPracticeView, 'contentType' | 'durationSeconds'>
): string {
  const min = minutesOf(practice.durationSeconds);
  return [KIND_WORD[practice.contentType], min ? `${min} min` : null]
    .filter(Boolean)
    .join(' · ');
}
const joinAnd = (words: string[]) =>
  words.join(', ').replace(/, ([^,]*)$/, ' and $1');

/* ── The path, as the curriculum holds it ──────────────────────────────────── */

export interface SalesStage {
  /** Its place in the path, from 0. */
  i: number;
  /** I, II, III. */
  num: string;
  name: string;
  named: boolean;
  gloss: string | null;
  about: LongText | null;
  image: string | null;
  /**
   * Its clip (H P4): its media's public 30 s preview playlist, played muted
   * and looped while its chapter is on screen, `image` its poster.
   */
  clip: string | null;
  /** "3 practices · 40 min". */
  quiet: string;
  practices: { title: string; line: string }[];
}

export interface SalesPath {
  stages: SalesStage[];
  total: number;
  /** Every practice's minutes, those that have a length. */
  minutes: number[];
  minAll: number;
  kinds: (keyof typeof KINDS_WORD)[];
}

export function pathOf(stages: readonly JourneyStageView[]): SalesPath {
  const sorted = [...stages].sort((a, b) => a.sortOrder - b.sortOrder);
  const minutes: number[] = [];
  const kinds = new Set<keyof typeof KINDS_WORD>();
  let total = 0;
  const out = sorted.map((stage, i): SalesStage => {
    const practices = [...stage.practices].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    let min = 0;
    for (const practice of practices) {
      const m = minutesOf(practice.durationSeconds);
      if (m) minutes.push(m);
      min += m;
      kinds.add(practice.contentType);
    }
    total += practices.length;
    const name = stage.name?.trim() ?? '';
    return {
      i,
      num: romanOf(i + 1),
      name: name || `Stage ${romanOf(i + 1)}`,
      named: name.length > 0,
      gloss: stage.gloss?.trim() || null,
      about: longOf(stage.about ?? undefined, SHOW.about),
      image: stage.imageUrl ?? null,
      clip: stage.clipUrl ?? null,
      quiet: [plural(practices.length, 'practice'), min ? `${min} min` : null]
        .filter(Boolean)
        .join(' · '),
      practices: practices.map((p) => ({ title: p.title, line: kindLen(p) })),
    };
  });
  return {
    stages: out,
    total,
    minutes,
    minAll: minutes.reduce((a, b) => a + b, 0),
    kinds: (['audio', 'video', 'written'] as const).filter((k) => kinds.has(k)),
  };
}

/** What it asks of you, in numbers the app already knows (H `factsOf`). */
export function factsOf(path: SalesPath): [string, string][] {
  if (!path.stages.length) return [];
  const lo = Math.min(...path.minutes);
  const hi = Math.max(...path.minutes);
  const out: ([string, string] | null)[] = [
    [String(path.total), path.total === 1 ? 'practice' : 'practices'],
    path.minutes.length
      ? [lo === hi ? `${lo} min` : `${lo} to ${hi} min`, 'each']
      : null,
    path.minAll ? [hours(path.minAll), 'in all'] : null,
    [String(path.stages.length), path.stages.length === 1 ? 'stage' : 'stages'],
  ];
  return out.filter((f): f is [string, string] => f !== null);
}

/* ── The offer: what the quiet button leads with, and the ways in ─────────── */

export type WayKind = 'tier' | 'subscription' | 'purchase';

/**
 * What the quiet button leads with (H `leadOf`; the owner: "don't start with
 * the highest price; it should be the sub price /mo"): the lowest monthly
 * price where a membership or a plan opens it, the one-off second; the one-off
 * where only buying opens it. Where nothing is open there is no lead: H's
 * sample has free portals, the app has none, and a course with no way in is
 * not open for enrolment (the checkout says so). Nothing on the page may send
 * a visitor to that dead end, so the quiet button is not drawn.
 */
export interface Lead {
  kind: WayKind;
  label: string;
  second: string | null;
}
/** Open only when the offer read lists it (`offer.paths`, the authoritative list). */
const isOpen = (offer: CourseOffer, path: CourseAccessPath): boolean =>
  offer.paths.includes(path);
export function leadOf(offer: CourseOffer): Lead | null {
  const monthly = [
    ...(offer.subscription && isOpen(offer, 'subscription')
      ? [
          {
            kind: 'subscription' as const,
            cents: offer.subscription.priceMonthly,
            from: false,
          },
        ]
      : []),
    ...(isOpen(offer, 'tier') ? offer.tiers : []).map((tier) => ({
      kind: 'tier' as const,
      cents: tier.priceMonthly,
      from: true,
    })),
  ].sort((a, b) => a.cents - b.cents);
  const own = isOpen(offer, 'purchase')
    ? (offer.purchase?.priceCents ?? null)
    : null;
  const first = monthly[0];
  if (first) {
    const from = first.from ? 'from ' : '';
    return {
      kind: first.kind,
      label: `Begin, ${from}${formatCleanPrice(first.cents)} a month`,
      second: own !== null ? `or ${formatCleanPrice(own)} to own` : null,
    };
  }
  if (own !== null)
    return {
      kind: 'purchase',
      label: `Begin for ${formatCleanPrice(own)}`,
      second: 'Once, and yours to keep',
    };
  return null;
}

export interface Way {
  kind: WayKind;
  /** The checkout's path id (`offer-paths.ts`): `purchase`, `subscription-monthly`, `tier:<id>`. */
  pathId: string;
  over: string;
  price: string;
  per: string;
  ticks: string[];
  button: string;
}

/** The ways in, the lead first, as the quiet button said it (H `chPrice`). */
/** The ways in, the lead's first; empty when no path is open. */
export function waysOf(offer: CourseOffer, orgName: string): Way[] {
  const lead = leadOf(offer);
  const tier = isOpen(offer, 'tier') ? offer.tiers[0] : undefined;
  const sub = isOpen(offer, 'subscription') ? offer.subscription : null;
  const own = isOpen(offer, 'purchase') ? offer.purchase : null;
  const tierWay: Way | null = tier
    ? {
        kind: 'tier',
        pathId: `tier:${tier.tierId}`,
        over: tier.tierName,
        price: `from ${formatCleanPrice(tier.priceMonthly)}`,
        per: ' a month',
        ticks: [
          `This portal, and everything else ${orgName} makes`,
          ...(tier.priceAnnual > 0 && tier.priceAnnual < tier.priceMonthly * 12
            ? [
                `Save ${Math.round((1 - tier.priceAnnual / (tier.priceMonthly * 12)) * 100)}% with a year. Cancel any time.`,
              ]
            : ['Cancel any time.']),
        ],
        button: 'Become a member',
      }
    : null;
  const subWay: Way | null = sub
    ? {
        kind: 'subscription',
        pathId: 'subscription-monthly',
        over: 'This portal, monthly',
        price: formatCleanPrice(sub.priceMonthly),
        per: ' a month',
        ticks: [
          `Or ${formatCleanPrice(sub.priceAnnual)} a year`,
          'Stop any time; your place is kept',
        ],
        button: `Begin, ${formatCleanPrice(sub.priceMonthly)} a month`,
      }
    : null;
  const ownWay: Way | null = own
    ? {
        kind: 'purchase',
        pathId: 'purchase',
        over: 'Own it',
        price: formatCleanPrice(own.priceCents),
        per: ' once',
        ticks: ['Yours to keep, to walk again'],
        button: `Buy for ${formatCleanPrice(own.priceCents)}`,
      }
    : null;
  const order =
    lead?.kind === 'tier'
      ? [tierWay, subWay, ownWay]
      : lead?.kind === 'subscription'
        ? [subWay, tierWay, ownWay]
        : [ownWay, tierWay, subWay];
  return order.filter((way): way is Way => way !== null);
}

/* ── The chapters ──────────────────────────────────────────────────────────── */

interface Base {
  /** The page's anchor and the walks' handle: H's chapter ids. */
  id: string;
  /** The builder section it is drawn from, for "Open in the builder". */
  sectionId: string | null;
  /** Its name in the list of chapters. */
  name: string;
  arc: ChapterArc;
}

export interface FilmChapter extends Base {
  kind: 'film';
  eyebrow: string;
  title: string;
  long: boolean;
  lede: LongText | null;
  meta: string;
  /** full: the picture fills the screen; poster: a lettered cover, framed; light: no picture. */
  look: 'full' | 'poster' | 'light';
  lettered: boolean;
  image: string | null;
  /**
   * The film the first screen plays (H kit/portalpage.js:149-151, :195: the
   * app's intro film, else its hero clip; H has no film chapter of its own):
   * `intro` when the course has one attached, else `hero` when its hero shows
   * a clip, else none, and the screen is named The portal.
   */
  film: 'intro' | 'hero' | null;
  /** The name of the next chapter, for See inside. */
  next: string;
}
export interface AcheChapter extends Base {
  kind: 'ache';
  eyebrow: string;
  heading: string | null;
  body: LongText | null;
  signs: string[];
  /** A sign over 64 characters: one fewer shows. */
  longSigns: boolean;
}
export interface TurnChapter extends Base {
  kind: 'turn';
  eyebrow: string;
  heading: string | null;
  body: LongText | null;
  nowLabel: string;
  afterLabel: string;
  rows: [string, string][];
  longRows: boolean;
}
export interface StageChapter extends Base {
  kind: 'stage';
  where: string;
  single: boolean;
  stages: SalesStage[];
  /** Every stop on the path: on this screen, passed, or still to come. */
  stops: { num: string; state: 'on' | 'past' | 'ahead' }[];
  many: boolean;
  /** A screen of three stages: the first picture among them, as a band. */
  band: string | null;
}
export interface FeelChapter extends Base {
  kind: 'feel';
  eyebrow: string;
  heading: string | null;
  body: LongText | null;
  items: { title: string; detail: string | null }[];
  long: boolean;
}
export interface ReelChapter extends Base {
  kind: 'reel';
  eyebrow: string;
  heading: string | null;
  caption: string | null;
}
export interface GuideChapter extends Base {
  kind: 'guide';
  eyebrow: string;
  guide: string;
  initials: string;
  role: string | null;
  credentials: string[];
  quote: string | null;
  quoteLen: Len;
  story: string | null;
}
export interface ProofChapter extends Base {
  kind: 'proof';
  eyebrow: string;
  heading: string | null;
  quotes: { quote: LongText; by: string; len: Len }[];
}
export interface FaqChapter extends Base {
  kind: 'faq';
  eyebrow: string;
  heading: string | null;
  facts: [string, string][];
  items: { question: string; answer: LongText }[];
}
export interface PriceChapter extends Base {
  kind: 'price';
  eyebrow: string;
  heading: string;
  headingLen: Len;
  body: LongText | null;
  gets: string[];
  /** Null when the offer could not be read: the chapter says so, and shows no price. */
  ways: Way[] | null;
  /** A disputed owner's notice (Codex-2hxff.60), in place of every way in. */
  paused: { title: string; body: string } | null;
}
export type Chapter =
  | FilmChapter
  | AcheChapter
  | TurnChapter
  | StageChapter
  | FeelChapter
  | ReelChapter
  | GuideChapter
  | ProofChapter
  | FaqChapter
  | PriceChapter;

export interface SalesInput {
  sections: readonly KitSection[];
  course: Pick<
    JourneyCourseView,
    | 'title'
    | 'lede'
    | 'kicker'
    | 'heroImageUrl'
    | 'coverImageUrl'
    | 'filmsAttached'
  >;
  stages: readonly JourneyStageView[];
  testimonials: readonly JourneyTestimonialView[];
  offer: CourseOffer | null;
  orgName: string;
  /** The viewer owns the course but a payment on it is disputed: no Buy or Join. */
  hold?: CourseDisputeHold | null;
  /** The page's cover carries its own lettering (`design.lettered`, Codex-4mxee.10.2). */
  lettered?: boolean;
}

export interface SalesPage {
  chapters: Chapter[];
  lead: Lead | null;
}

const has = (v: string | null | undefined): v is string => !!v?.trim();
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

function chapterOf(
  type: ChapterType,
  section: KitSection,
  ctx: { path: SalesPath; input: SalesInput }
): Chapter | null {
  const raw = section.props ?? {};
  const base = (eyebrow: string | undefined) => ({
    id: type,
    sectionId: section.id,
    name: eyebrow || OVER[type],
    arc: ARCS[type],
  });
  if (type === 'ache') {
    const x = problemDefinition.coerce(raw);
    const signs = x.points ?? [];
    if (!has(x.heading) && !has(x.body) && !signs.length) return null;
    return {
      ...base(x.eyebrow),
      kind: 'ache',
      eyebrow: x.eyebrow || OVER.ache,
      heading: x.heading ?? null,
      body: longOf(x.body, signs.length ? SHOW.glanceLede : SHOW.body),
      signs,
      longSigns: signs.some((s) => s.length > 64),
    };
  }
  if (type === 'turn') {
    const x = transformationDefinition.coerce(raw);
    const before = x.before ?? [];
    const after = x.after ?? [];
    if (!has(x.heading) && !has(x.body) && !before.length && !after.length)
      return null;
    const rows = Array.from(
      { length: Math.max(before.length, after.length) },
      (_, i): [string, string] => [before[i] ?? '', after[i] ?? '']
    );
    return {
      ...base(x.eyebrow),
      kind: 'turn',
      eyebrow: x.eyebrow || OVER.turn,
      heading: x.heading ?? null,
      body: longOf(x.body, rows.length ? SHOW.glanceLede : SHOW.body),
      nowLabel: x.beforeLabel || 'Now',
      afterLabel: x.afterLabel || 'After',
      rows,
      longRows: rows.some(([a, b]) => a.length > 32 || b.length > 32),
    };
  }
  if (type === 'feel') {
    const x = benefitsDefinition.coerce(raw);
    const items = (x.items ?? []).map((item) => ({
      title: item.title,
      detail: item.detail?.trim() || null,
    }));
    if (!has(x.heading) && !has(x.body) && !items.length) return null;
    return {
      ...base(x.eyebrow),
      kind: 'feel',
      eyebrow: x.eyebrow || OVER.feel,
      heading: x.heading ?? null,
      body: longOf(x.body, items.length ? SHOW.glanceLede : SHOW.body),
      items,
      long: items.some((item) => (item.title || item.detail || '').length > 40),
    };
  }
  if (type === 'reel') {
    // Left out when the course has no reel attached (H: no media, no chapter).
    if (!ctx.input.course.filmsAttached?.reel) return null;
    const x = previewDefinition.coerce(raw);
    return {
      ...base(x.eyebrow),
      kind: 'reel',
      eyebrow: x.eyebrow || OVER.reel,
      heading: x.heading ?? null,
      caption: x.caption ?? null,
    };
  }
  if (type === 'guide') {
    const x = instructorDefinition.coerce(raw);
    if (!has(x.name)) return null;
    const quote = x.quote?.trim() || null;
    return {
      ...base(x.eyebrow),
      kind: 'guide',
      eyebrow: x.eyebrow || OVER.guide,
      guide: x.name,
      initials: initialsOf(x.name),
      role: x.role ?? null,
      credentials: x.credentials ?? [],
      quote: quote ? quote.replace(/[.!?]?$/, (m) => m || '.') : null,
      quoteLen: lenOf(quote ?? '', 120, 200),
      story: x.body?.trim() || null,
    };
  }
  if (type === 'proof') {
    const x = testimonialsDefinition.coerce(raw);
    const all = voices(ctx.input.testimonials, x.items);
    if (!all.length) return null;
    return {
      ...base(x.eyebrow),
      kind: 'proof',
      eyebrow: x.eyebrow || OVER.proof,
      heading: x.heading ?? null,
      quotes: all.map((v, i) => ({
        quote: cutText(v.quote, i === 0 ? SHOW.glanceQuote : SHOW.quote),
        by: [v.name, v.detail].filter(has).join(', '),
        len: lenOf(v.quote, 120, 260),
      })),
    };
  }
  // faq
  const x = faqDefinition.coerce(raw);
  const items = (x.items ?? []).filter((q) => has(q.question));
  if (!items.length) return null;
  return {
    ...base(x.eyebrow),
    kind: 'faq',
    eyebrow: x.eyebrow || OVER.faq,
    heading: x.heading ?? null,
    facts: factsOf(ctx.path),
    items: items.map((q) => ({
      question: q.question,
      answer: cutText(q.answer ?? '', SHOW.answer),
    })),
  };
}

/** The stages as screens: one each up to six, three to a screen past six. */
export function stageScreens(path: SalesPath): StageChapter[] {
  const all = path.stages;
  const groups: SalesStage[][] =
    all.length <= FOLD_AT
      ? all.map((s) => [s])
      : Array.from({ length: Math.ceil(all.length / PER_FOLD) }, (_, g) =>
          all.slice(g * PER_FOLD, g * PER_FOLD + PER_FOLD)
        );
  const many = all.length > FOLD_AT;
  return groups.map((group) => {
    const first = group[0] as SalesStage;
    const last = group[group.length - 1] as SalesStage;
    const single = group.length === 1;
    const mid = group[Math.floor(group.length / 2)] as SalesStage;
    const on = new Set(group.map((s) => s.i));
    return {
      kind: 'stage',
      id: `stage-${first.i}`,
      sectionId: null,
      name: single
        ? first.named
          ? `Stage ${first.num}, ${first.name}`
          : `Stage ${first.num}`
        : `Stages ${first.num} to ${last.num}`,
      arc: stageArc(mid.i, all.length),
      where: `The path · ${single ? `stage ${first.i + 1} of ${all.length}` : `stages ${first.i + 1} to ${last.i + 1} of ${all.length}`}`,
      single,
      stages: group,
      stops: all.map((s) => ({
        num: s.num,
        state: on.has(s.i) ? 'on' : s.i < last.i ? 'past' : 'ahead',
      })),
      many,
      band: single ? null : (group.find((s) => s.image)?.image ?? null),
    };
  });
}

/**
 * The page's chapters, from the creator's sections (H `storyChapters` in its
 * decided form, `pform=glance`), and what the quiet button leads with.
 */
export function salesPageOf(input: SalesInput): SalesPage {
  const path = pathOf(input.stages);
  const live = input.sections.filter((s) => s.enabled !== false);
  const seen = new Set<StoryType>();
  const order: { type: StoryType; section: KitSection }[] = [];
  for (const section of live) {
    const type = (STORY_OF as Partial<Record<string, StoryType>>)[section.type];
    if (!type || seen.has(type)) continue;
    seen.add(type);
    order.push({ type, section });
  }
  const hero = order.find((o) => o.type === 'hero')?.section ?? null;
  const invite = order.find((o) => o.type === 'invite')?.section ?? null;
  const middle = order.filter((o) => o.type !== 'hero' && o.type !== 'invite');
  // No curriculum section: the stages still come, before the guide or else last.
  if (!seen.has('map') && path.stages.length) {
    const at = middle.findIndex((o) => o.type === 'guide');
    middle.splice(at < 0 ? middle.length : at, 0, {
      type: 'map',
      section: { id: '', type: 'curriculum', enabled: true, props: {} },
    });
  }
  const mid: Chapter[] = [];
  for (const { type, section } of middle) {
    if (type === 'map') {
      mid.push(...stageScreens(path));
      continue;
    }
    const made = isChapterType(type)
      ? chapterOf(type, section, { path, input })
      : null;
    if (made) mid.push(made);
  }
  // The world's arc follows the story's shape, whatever the order (H storyChapters).
  const first = mid.findIndex((c) => c.kind === 'stage');
  let last = -1;
  mid.forEach((c, i) => {
    if (c.kind === 'stage') last = i;
  });
  mid.forEach((c, i) => {
    if (c.kind === 'stage') return;
    if (first < 0) {
      const k = (i + 1) / (mid.length + 1);
      c.arc = { depth: 0.15 + 0.15 * k, dawn: 0.8 * k, phase: 0.5 };
    } else if (i < first) {
      const k = (i + 1) / (first + 1);
      c.arc = { depth: 0.12 + 0.26 * k, dawn: 0, phase: 0.45 };
    } else if (i > last) {
      const k = (i - last) / (mid.length - last);
      c.arc = { depth: 0.22, dawn: 0.4 + 0.4 * k, phase: 0.5 };
    } else {
      c.arc = { ...(mid[i - 1]?.arc ?? ARCS.ache) };
    }
  });

  const heroProps = heroDefinition.coerce(hero?.props ?? {});
  const guide = mid.find((c): c is GuideChapter => c.kind === 'guide');
  const facts = [
    plural(path.stages.length, 'stage'),
    plural(path.total, 'practice'),
    path.minAll ? `about ${hours(path.minAll)}` : null,
  ]
    .filter(Boolean)
    .map((f) => (f as string).replace(/ /g, ' '))
    .join(' · ');
  const image = input.course.heroImageUrl ?? input.course.coverImageUrl ?? null;
  // Whether the cover carries its own lettering: the page's, beside its world.
  const lettered = input.lettered === true;
  const next = mid[0]?.name ?? 'The price';
  const attached = input.course.filmsAttached;
  const heroClip =
    attached?.hero === true &&
    heroProps.media !== 'image' &&
    heroProps.media !== 'none';
  const plays = attached?.intro ? 'intro' : heroClip ? 'hero' : null;
  const film: FilmChapter = {
    kind: 'film',
    id: 'film',
    sectionId: hero?.id ?? null,
    name: plays ? 'The film' : 'The portal',
    arc: AROUND.film,
    eyebrow: heroProps.eyebrow || input.course.kicker || 'A portal',
    title: input.course.title,
    long: input.course.title.length > 34,
    lede: longOf(heroProps.body || input.course.lede || undefined, SHOW.lede),
    meta: [guide ? `Guided by ${guide.guide}` : null, facts]
      .filter(Boolean)
      .join(' · '),
    look: !image ? 'light' : lettered ? 'poster' : 'full',
    lettered,
    image,
    film: plays,
    next: next.charAt(0).toLowerCase() + next.slice(1),
  };

  const hold = input.hold ?? null;
  const lead = input.offer && !hold ? leadOf(input.offer) : null;
  const inviteProps = pricingDefinition.coerce(invite?.props ?? {});
  const heading = inviteProps.heading || input.course.title;
  const kinds = path.kinds.map((k) => KINDS_WORD[k]);
  const price: PriceChapter = {
    kind: 'price',
    id: 'price',
    sectionId: invite?.id ?? null,
    name: 'The price',
    arc: AROUND.price,
    eyebrow: inviteProps.eyebrow || 'Begin',
    heading,
    headingLen: lenOf(heading, 40, 70),
    body: longOf(inviteProps.body, SHOW.body),
    gets: [
      `${plural(path.stages.length, 'stage')}, ${plural(path.total, 'practice')}${kinds.length ? `: ${joinAnd(kinds)}` : ''}`,
      `${path.minAll ? `About ${hours(path.minAll)}, at` : 'At'} your own pace. Your place is kept.`,
      ...(guide ? [`Guided by ${guide.guide}`] : []),
    ],
    // null: the offer could not be read (the checkout stays reachable); []:
    // read, and nothing is open.
    ways: hold ? [] : input.offer ? waysOf(input.offer, input.orgName) : null,
    paused: hold
      ? { title: COPY.cta.pausedTitle, body: pausedLine(hold) }
      : null,
  };

  return { chapters: [film, ...mid, price], lead };
}

/** The world's arc at a chapter: its own, travelling to its place. */
export function arcAt(chapters: readonly Chapter[], i: number): WorldArc {
  return { travel: i, ...(chapters[i]?.arc ?? AROUND.film) };
}
