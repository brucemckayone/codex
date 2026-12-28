/**
 * A portal's page as ONE plain object: what the drawn sales pages
 * (`$lib/components/portal-page/drawn`) say, made from what a portal holds
 * today. PURE, and total: any stored page gives a document that can be drawn.
 *
 * Every page reads this and nothing else, so which page draws a portal is one
 * choice and changing it loses nothing.
 *
 * - The words are the creator's, read through each section's own definition
 *   (its fields and their limits). A thing nobody wrote is null or empty, and
 *   its part is left out. So are the words a section was made with that nobody
 *   has changed: the page would print them large, as the creator's own.
 * - Kinds, lengths and totals come from the curriculum. A length is said only
 *   when all of it is known: a stage with one practice nobody has timed says
 *   none, rather than a sum that is too small.
 * - The ways in and every price come only from the offer
 *   (`offer-paths.ts`, which the checkout reads too). An offer that could not
 *   be read is not an offer with nothing in it: see {@link DocOffer}.
 *
 * What today's sections say that these pages have no place for: a problem's
 * signs, a transformation's "before", the benefits, the reel, a guide's
 * credentials, and the headings over lists (`next/portal-contract.md`).
 */
import type {
  JourneyPracticeView,
  JourneyStageView,
  PracticeContentType,
} from '@codex/shared-types';
import { extractPlainText } from '@codex/validation/pure';
import { stageArc } from '$lib/components/ui/PortalWorld/world-model';
import { romanOf } from '$lib/for-you/portal-path';
import type { KitSection, SectionTypeId } from '$lib/page-builder/kit';
import { faqDefinition } from '$lib/page-builder/kit/blocks/faq/definition';
import { heroDefinition } from '$lib/page-builder/kit/blocks/hero/definition';
import { instructorDefinition } from '$lib/page-builder/kit/blocks/instructor/definition';
import { problemDefinition } from '$lib/page-builder/kit/blocks/problem/definition';
import { testimonialsDefinition } from '$lib/page-builder/kit/blocks/testimonials/definition';
import { transformationDefinition } from '$lib/page-builder/kit/blocks/transformation/definition';
import { COPY } from '$lib/page-builder/kit/model/copy';
import { pausedLine } from '$lib/page-builder/kit/model/cta';
import { withoutStarterWords } from '$lib/page-builder/kit/model/starter-words';
import type { BlockDefinition } from '$lib/page-builder/kit/model/types';
import {
  deriveOfferPaths,
  type OfferCourseLike,
  type OfferPath,
} from '$lib/page-builder/offer-paths';
import { getShareImage, getThumbnailUrl } from '$lib/utils/image';
import type { SalesInput } from './chapters';
import { placedVoices, placesIn, questionPlaces } from './places';

/** Something said large, and what the creator wrote after it, said small. */
export interface Said {
  say: string;
  more: string | null;
}

export interface DocPractice {
  title: string;
  /** Film, Recording or Reading. */
  kind: string;
  /** Whole minutes, or null when it has none or nobody knows. */
  min: number | null;
}

export interface DocStage {
  i: number;
  /** I, II, III. */
  num: string;
  name: string;
  /** False when the creator left the name empty and it is "Stage II". */
  named: boolean;
  gloss: string | null;
  about: string | null;
  /** The picture chosen for it, else a frame of its film, else its first practice's that has one. */
  image: string | null;
  practices: DocPractice[];
  /** All its minutes, or null when any of them is not known. */
  min: number | null;
  /** Where it stands in the story: how deep, and whether it is the return. */
  depth: number;
  dawn: number;
}

/** How someone pays: once, by the month or the year for this portal, or as a member. */
export type WayId = 'once' | 'month' | 'year' | 'member';

export interface DocWay {
  id: WayId;
  /** The checkout's own id for it (`offer-paths.ts`). */
  pathId: string;
  name: string;
  /** The name is the creator's, not one of ours that says how it is paid. */
  own: boolean;
  price: string;
  /** "once", "a month", "a year". */
  per: string;
  /** What is true once they have joined this way. */
  keep: string;
  button: string;
  /** "£15 a month", "£69". */
  short: string;
}

/**
 * What can be bought. Four different things, each with its own words:
 * - open: these are the ways in, the lowest monthly price first;
 * - closed: the offer was read, and there is no way in; or it was on sale once,
 *   and its creator took it off;
 * - unread: the offer could not be read, so nothing is said about price;
 * - paused: this person has it, and a payment on it is disputed.
 */
export type DocOffer =
  | { state: 'open'; ways: [DocWay, ...DocWay[]] }
  | { state: 'closed'; offSale?: true }
  | { state: 'unread' }
  | { state: 'paused'; head: string; text: string };

export interface PortalDocument {
  org: string;
  title: string;
  /** One sentence under the title. */
  line: string | null;
  /** Who it is for, or where they are now. */
  forYou: Said | null;
  /**
   * What will be different, a line each. `at`, here and in the lists below: its
   * place in the list that was given, empty ones counted (`places.ts`).
   */
  after: { text: string; at: number }[];
  /** What to have ready: a quiet room, a candle. */
  needs: string | null;
  guide: {
    name: string;
    role: string | null;
    words: string | null;
  } | null;
  /** The film the page can play: the course's own, else its opening clip. */
  film: 'intro' | 'hero' | null;
  stages: DocStage[];
  totals: { stages: number; practices: number; min: number | null };
  voices: { text: string; by: string; at: number }[];
  faq: { q: string; a: string; at: number }[];
  cover: {
    src: string;
    width: number | null;
    height: number | null;
    /** The drawing made from it, for a paper ground and for a dark one. */
    drawn: { paper: string; dark: string } | null;
  } | null;
  offer: DocOffer;
}

/** What each page has room for, in characters, before the rest is said small. */
export const ROOM = { forYou: 240, guide: 280 } as const;

const KIND: Record<PracticeContentType, string> = {
  audio: 'Recording',
  video: 'Film',
  written: 'Reading',
};

const text = (value: string | null | undefined): string | null =>
  value?.trim() || null;

/** A text that is too long to say large: its first sentences, and the rest. */
export function said(value: string, most: number): Said {
  const all = value.trim();
  if (all.length <= most) return { say: all, more: null };
  const sentences = all.match(/[^.!?…]+[.!?…]+["”’)]*\s*|[^.!?…]+$/g) ?? [all];
  let end = 0;
  for (const sentence of sentences) {
    if (end > 0 && end + sentence.trimEnd().length > most) break;
    end += sentence.length;
  }
  return { say: all.slice(0, end).trim(), more: text(all.slice(end)) };
}

/** The first section of a type that the creator has not hidden. */
function propsOf(sections: readonly KitSection[], type: SectionTypeId) {
  return sections.find((s) => s.type === type && s.enabled !== false)?.props;
}

/** What the creator wrote in it: nothing, when there is none or they have hidden it. */
const writtenIn = <P extends object>(
  { sections, course }: Pick<SalesInput, 'sections' | 'course'>,
  definition: BlockDefinition<P>
): P =>
  definition.coerce(
    withoutStarterWords(definition, propsOf(sections, definition.type) ?? {}, {
      courseTitle: course.title,
    })
  );

const minutes = (practice: JourneyPracticeView): number | null =>
  practice.durationSeconds
    ? Math.max(1, Math.round(practice.durationSeconds / 60))
    : null;

/** The sum, or null when there is nothing to add or one of them is not known. */
function sumOf(parts: readonly (number | null)[]): number | null {
  let sum = 0;
  for (const part of parts) {
    if (part === null) return null;
    sum += part;
  }
  return parts.length ? sum : null;
}

const bySortOrder = (a: { sortOrder: number }, b: { sortOrder: number }) =>
  a.sortOrder - b.sortOrder;

export function stagesOf(stages: readonly JourneyStageView[]): DocStage[] {
  return [...stages].sort(bySortOrder).map((stage, i, all) => {
    const own = [...stage.practices].sort(bySortOrder);
    const practices = own.map((practice) => ({
      title: practice.title,
      kind: KIND[practice.contentType] ?? KIND.written,
      min: minutes(practice),
    }));
    const { depth, dawn } = stageArc(i, all.length);
    const name = text(stage.name);
    const image =
      stage.pictureUrl ??
      stage.imageUrl ??
      own.find((p) => p.thumbnailUrl)?.thumbnailUrl;
    return {
      i,
      num: romanOf(i + 1),
      name: name ?? `Stage ${romanOf(i + 1)}`,
      named: name !== null,
      gloss: text(stage.gloss),
      about: text(stage.about),
      image: image ? getThumbnailUrl(image, 'lg') : null,
      practices,
      min: sumOf(practices.map((p) => p.min)),
      depth,
      dawn,
    };
  });
}

/* ── The ways in ───────────────────────────────────────────────────────────── */

const STOP = 'Stop any time, and your place is kept.';

/** One real way in, in these pages' words. A name the creator gave it stays. */
function wayOf(path: OfferPath, named: boolean): DocWay {
  const price = path.priceLabel;
  const common = { pathId: path.id, own: named, price };
  if (path.kind === 'purchase')
    return {
      ...common,
      id: 'once',
      name: named ? path.name : 'Buy it once',
      per: 'once',
      keep: 'It stays open to you, with no end date.',
      button: `Begin for ${price}`,
      short: price,
    };
  const year = path.billingInterval === 'annual';
  const per = year ? 'a year' : 'a month';
  const short = `${price} ${per}`;
  if (path.kind === 'tier')
    return {
      ...common,
      id: 'member',
      // A membership is the space's own: its name is never the page's to change.
      name: path.name,
      own: true,
      per,
      keep: 'Open for as long as you are a member.',
      button: `Join for ${short}`,
      short,
    };
  return {
    ...common,
    id: year ? 'year' : 'month',
    name: named
      ? path.name
      : year
        ? 'This portal, for a year'
        : 'This portal, by the month',
    per,
    keep: `Open for as long as you pay. ${STOP}`,
    button: `Begin for ${short}`,
    short,
  };
}

/** By the month first, the lowest first; then by the year; what is paid once is last. */
const RANK: Record<WayId, number> = { member: 0, month: 0, year: 1, once: 2 };

/** What a way in is called when nobody has named it: the checkout's own words, asked of it and not copied. */
function plainNames(course: OfferCourseLike): Map<string, string> {
  const all = deriveOfferPaths(
    {
      courseId: '',
      organizationId: '',
      paths: ['purchase', 'subscription'],
      purchase: { priceCents: 0 },
      subscription: { planId: '', priceMonthly: 0, priceAnnual: 0 },
      tiers: [],
      entitled: false,
    },
    course
  );
  return new Map(all.map(({ id, name }) => [id, name]));
}

/**
 * The ways in as these pages say them, in these pages' order. The checkout
 * says them with this too, so a way is never called two things.
 */
export function waysOf(
  paths: readonly OfferPath[],
  course: OfferCourseLike
): DocWay[] {
  const plain = plainNames(course);
  return paths
    .map((path) => ({
      cents: path.priceCents,
      way: wayOf(path, path.name !== plain.get(path.id)),
    }))
    .sort((a, b) => RANK[a.way.id] - RANK[b.way.id] || a.cents - b.cents)
    .map(({ way }) => way);
}

export function offerOf(
  input: Pick<SalesInput, 'offer' | 'offSale' | 'hold' | 'course' | 'sections'>
): DocOffer {
  if (input.hold)
    return {
      state: 'paused',
      head: COPY.cta.pausedTitle,
      text: pausedLine(input.hold),
    };
  if (input.offSale) return { state: 'closed', offSale: true };
  if (!input.offer) return { state: 'unread' };
  const [first, ...rest] = waysOf(
    deriveOfferPaths(
      input.offer,
      input.course,
      propsOf(input.sections, 'pricing')
    ),
    input.course
  );
  return first
    ? { state: 'open', ways: [first, ...rest] }
    : { state: 'closed' };
}

/* ── The whole of it ───────────────────────────────────────────────────────── */

/**
 * The line under the title, and who it is for. A problem section says who it
 * is for, and then the opening's words are the line. Without one, a portal
 * that has both a short line (its eyebrow or kicker) and a longer text uses
 * them for the two, so nothing written is lost and nothing is said twice.
 */
function openingOf(input: SalesInput): Pick<PortalDocument, 'line' | 'forYou'> {
  const hero = writtenIn(input, heroDefinition);
  const problem = writtenIn(input, problemDefinition);
  const short = text(hero.eyebrow) ?? text(input.course.kicker);
  const long = text(hero.body) ?? text(extractPlainText(input.course.lede));
  const head = text(problem.heading);
  const body = text(problem.body);
  if (head) return { line: long ?? short, forYou: { say: head, more: body } };
  if (body) return { line: long ?? short, forYou: said(body, ROOM.forYou) };
  if (short && long) return { line: short, forYou: said(long, ROOM.forYou) };
  return { line: long ?? short, forYou: null };
}

function guideOf(input: SalesInput): PortalDocument['guide'] {
  const guide = writtenIn(input, instructorDefinition);
  const name = text(guide.name);
  if (!name) return null;
  const body = text(guide.body);
  return {
    name,
    role: text(guide.role),
    words: text(guide.quote) ?? (body ? said(body, ROOM.guide).say : null),
  };
}

function filmOf(input: SalesInput): PortalDocument['film'] {
  const attached = input.course.filmsAttached;
  if (attached?.intro) return 'intro';
  const { media } = heroDefinition.coerce(
    propsOf(input.sections, 'hero') ?? {}
  );
  return attached?.hero && media !== 'image' && media !== 'none'
    ? 'hero'
    : null;
}

export function portalDocumentOf(input: SalesInput): PortalDocument {
  const { course, sections } = input;
  const stages = stagesOf(input.stages);
  const practices = stages.flatMap((stage) => stage.practices);
  const change = writtenIn(input, transformationDefinition);
  const after = change.after ?? [];
  const afterAt = placesIn(
    propsOf(sections, 'transformation')?.after,
    after,
    (line) => transformationDefinition.coerce({ after: [line] }).after?.[0]
  );
  const asked = writtenIn(input, faqDefinition).items ?? [];
  const askedAt = questionPlaces(propsOf(sections, 'faq'), asked);
  const told = propsOf(sections, 'testimonials');
  const cover = course.coverImageUrl
    ? getShareImage(course.coverImageUrl)
    : null;
  const { paper, dark } = course.coverEngraving ?? {};
  return {
    org: input.orgName,
    title: text(course.title) ?? 'Untitled',
    ...openingOf(input),
    after: after.map((line, i) => ({ text: line, at: afterAt[i] })),
    needs: text(input.needs),
    guide: guideOf(input),
    film: filmOf(input),
    stages,
    totals: {
      stages: stages.length,
      practices: practices.length,
      min: sumOf(practices.map((p) => p.min)),
    },
    voices: told
      ? placedVoices(
          input.testimonials,
          told,
          writtenIn(input, testimonialsDefinition).items
        ).map(({ quote, name, detail, at }) => ({
          text: quote,
          by: [name, detail].filter(Boolean).join(', '),
          at,
        }))
      : [],
    faq: asked.map(({ question, answer }, i) => ({
      q: question,
      a: answer,
      at: askedAt[i],
    })),
    cover: cover
      ? {
          src: cover.url,
          width: cover.width ?? null,
          height: cover.height ?? null,
          drawn: paper && dark ? { paper, dark } : null,
        }
      : null,
    offer: offerOf(input),
  };
}
