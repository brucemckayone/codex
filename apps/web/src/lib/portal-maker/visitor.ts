/**
 * What a visitor's page is given, made from a portal as its creator is writing
 * it. The page beside the maker is the page visitors get, the same component,
 * so it can only be right if it is given the same thing.
 *
 * Both kinds of sales page start from one shape, `SalesInput`: today's page
 * (`salesPageOf`) and the drawn ones (`portalDocumentOf`). So this makes that,
 * and neither page knows whether a portal came from the maker or from its old
 * sections.
 *
 * Three things are settled here and nowhere else:
 * - a part the creator left off is not given to the page, and its words stay in
 *   the document;
 * - a question that only today's page asks reaches only today's page;
 * - a sentence of ours that the creator never replaced is shown by today's page,
 *   as it is now, and skipped by the drawn ones.
 *
 * What is empty is handed over in its place, and the page leaves it out. So the
 * place an item has there is its place in the document.
 */
import type {
  CourseOffer,
  JourneyStageView,
  OpenPortal,
  PortalChoice,
  PortalDoc,
  PortalPart,
  VisitorPortal,
} from '@codex/shared-types';
import { coverEngravingAt } from '@codex/validation/pure';
import type { KitSection, SectionTypeId } from '$lib/page-builder/kit';
import type { SalesInput } from '$lib/portals/sales/chapters';

/** The page every space has today. The only one that asks for `Today`. */
export const TODAY = 'today';

/** Today's page's own questions, kept in `choices.today`. */
export interface Today {
  /** A few words above the portal's name. */
  over: string;
  /** The signs they will recognise. */
  signs: string[];
  /** Before and after: whether it is shown, its two titles, the lines before. */
  turn: boolean;
  nowTitle: string;
  afterTitle: string;
  before: string[];
  /** What they will feel. */
  feel: boolean;
  feels: { title: string; line: string }[];
  /** The practice reel: a film's id. */
  reel: string;
  reelOn: boolean;
  /** The guide's long story, and what they have behind them. */
  story: string;
  credentials: string[];
  /** Above the price. */
  priceTitle: string;
  priceText: string;
  /** The light behind it, and a cover that carries its own title. */
  world: string;
  lettered: boolean;
}

const NOTHING: Today = {
  over: '',
  signs: [],
  turn: true,
  nowTitle: '',
  afterTitle: '',
  before: [],
  feel: true,
  feels: [],
  reel: '',
  reelOn: true,
  story: '',
  credentials: [],
  priceTitle: '',
  priceText: '',
  world: '',
  lettered: false,
};

/**
 * Today's answers, each of the kind its question asks for. The document allows
 * any kind of answer in any field, so one of another kind counts as not given.
 */
export function todayOf(doc: Pick<PortalDoc, 'choices'>): Today {
  const given: Record<string, PortalChoice> = doc.choices[TODAY] ?? {};
  const today: Record<string, unknown> = { ...NOTHING };
  for (const [key, empty] of Object.entries(NOTHING)) {
    const answer = given[key];
    if (answer == null) continue;
    if (Array.isArray(empty) !== Array.isArray(answer)) continue;
    if (typeof empty !== typeof answer) continue;
    if (Array.isArray(answer)) {
      const rows = key === 'feels';
      const kept = (answer as unknown[]).filter((item) =>
        rows
          ? typeof item === 'object' && item !== null
          : typeof item === 'string'
      );
      today[key] = kept;
    } else today[key] = answer;
  }
  return today as unknown as Today;
}

/** The light a page was given, for a page that asks for one. */
export function worldOf(doc: Pick<PortalDoc, 'choices'>, page: string): string {
  const given = doc.choices[page]?.world;
  return typeof given === 'string' ? given : '';
}

/** What surrounds the words: read with the portal, and not a part of it. */
export type Around = Pick<
  OpenPortal,
  'id' | 'pictures' | 'pieces' | 'memberships'
> & { orgId: string; orgName: string };

/** The first line said large, and the rest. A single long text is not a title. */
const LARGE = 140;
export function saidOf(forYou: string): { large: string; rest: string } {
  const at = forYou.indexOf('\n');
  if (at >= 0)
    return {
      large: forYou.slice(0, at).trim(),
      rest: forYou.slice(at + 1).trim(),
    };
  const only = forYou.trim();
  return only.length > LARGE
    ? { large: '', rest: only }
    : { large: only, rest: '' };
}

function offerOf(doc: PortalDoc, around: Around): CourseOffer {
  const { once, monthly, yearly, memberships } = doc.price;
  const tiers = around.memberships
    .filter(({ id, hidden }) => !hidden && memberships.includes(id))
    .map((tier) => ({
      tierId: tier.id,
      tierName: tier.name,
      priceMonthly: tier.monthly,
      priceAnnual: tier.yearly,
    }));
  const paths: CourseOffer['paths'] = [];
  if (once) paths.push('purchase');
  if (monthly && yearly) paths.push('subscription');
  if (tiers.length) paths.push('tier');
  return {
    courseId: around.id,
    organizationId: around.orgId,
    paths,
    purchase: once ? { priceCents: once } : null,
    subscription:
      monthly && yearly
        ? { planId: around.id, priceMonthly: monthly, priceAnnual: yearly }
        : null,
    tiers,
    entitled: false,
  };
}

function stagesOf(doc: PortalDoc, around: Around): JourneyStageView[] {
  return doc.stages.map((stage, i) => ({
    id: stage.id,
    name: stage.name,
    gloss: stage.gloss || null,
    about: stage.about || null,
    pictureUrl: stage.picture
      ? (around.pictures[stage.picture.key] ?? null)
      : null,
    sortOrder: i,
    practices: stage.practices.flatMap(({ content }, k) => {
      const piece = around.pieces[content];
      // Visitors are never shown one that was deleted, or isn't published yet.
      if (!piece || piece.gone || !piece.published) return [];
      return [
        {
          contentId: content,
          slug: null,
          title: piece.title,
          contentType: piece.kind,
          sortOrder: k,
          durationSeconds: piece.minutes === null ? null : piece.minutes * 60,
          thumbnailUrl: piece.picture,
        },
      ];
    }),
  }));
}

/** The creator's own words for the ways to pay, as the checkout reads them. */
function payWordsOf({ payWords: { ways, best } }: Pick<PortalDoc, 'payWords'>) {
  const ids = new Set([...Object.keys(ways), ...(best ? [best] : [])]);
  return [...ids].map((id) => {
    const { name = '', line = '', points = [] } = ways[id] ?? {};
    return { id, name, blurb: line, bullets: points, best: id === best };
  });
}

/** Letters a guide's quote holds. Longer is said as their text. */
const QUOTE = 240;

export interface VisitorOptions {
  /** Which page will draw it. */
  page: string;
}

/** All that its creator wrote or chose for its page, as that page takes it. */
export interface PageWords
  extends Pick<SalesInput, 'sections' | 'testimonials' | 'needs' | 'lettered'> {
  /** What it is, in a line; '' where this page doesn't say it. */
  line: string;
  /** An old page's own first picture, until its creator has chosen. */
  firstPicture: string | null;
  /** This page shows a film of the practice. */
  reel: boolean;
}

/**
 * Of a draft beside its creator, and of a portal as its visitors are given it
 * (`published.ts`): one function, so that the two can't differ.
 */
export function pageWordsOf(
  doc: VisitorPortal['doc'],
  pictures: Readonly<Record<string, string>>,
  { page }: VisitorOptions
): PageWords {
  const today = page === TODAY;
  const ours = new Set(doc.ours);
  /** Words as this page shows them: not at all where a drawn page finds ours. */
  const w = (text: string) => (!today && ours.has(text.trim()) ? '' : text);
  const on = (part: PortalPart) => !doc.off.includes(part);
  const own = todayOf(doc);
  const reel = today && own.reelOn && !!own.reel;

  const sections: KitSection[] = [];
  const add = (type: SectionTypeId, props: Record<string, unknown>) =>
    sections.push({ id: type, type, enabled: true, props } as KitSection);

  add('hero', {
    body: w(doc.line),
    ...(today && own.over ? { eyebrow: own.over } : {}),
  });
  if (on('why')) {
    const { large, rest } = saidOf(doc.forYou);
    add('problem', {
      heading: w(large),
      body: w(rest),
      ...(today ? { points: own.signs } : {}),
    });
  }
  if (today ? own.turn : on('why'))
    add('transformation', {
      after: doc.after.map(w),
      ...(today
        ? {
            before: own.before,
            beforeLabel: own.nowTitle,
            afterLabel: own.afterTitle,
          }
        : {}),
    });
  add('curriculum', {});
  if (today && own.feel && own.feels.length)
    add('benefits', {
      items: own.feels.map(({ title, line }) => ({ title, detail: line })),
    });
  if (reel) add('preview', {});
  if (on('guide'))
    add('instructor', {
      name: w(doc.guide.name),
      role: w(doc.guide.role),
      // A drawn page has room for more of them than its quote holds.
      ...(!today && w(doc.guide.words).length > QUOTE
        ? { body: w(doc.guide.words) }
        : { quote: w(doc.guide.words) }),
      ...(today ? { body: own.story, credentials: own.credentials } : {}),
    });
  if (on('voices')) add('testimonials', {});
  if (on('faq'))
    add('faq', {
      items: doc.faq.map(({ question, answer }) => ({
        question: w(question),
        answer: w(answer),
      })),
    });
  add('pricing', {
    offers: payWordsOf(doc),
    ...(today ? { heading: own.priceTitle, body: own.priceText } : {}),
  });

  return {
    sections,
    line: w(doc.line),
    firstPicture:
      today && doc.firstPicture
        ? (pictures[doc.firstPicture.key] ?? null)
        : null,
    reel,
    // Whole, as today's page shows them: a section's own items are cut.
    testimonials: on('voices')
      ? doc.voices.map(({ text, by }, i) => ({
          id: String(i),
          quote: w(text),
          authorName: w(by),
          authorContext: null,
          sortOrder: i,
        }))
      : [],
    // With who it is for: they are one part, and are left off together.
    needs: on('why') ? w(doc.needs) || null : null,
    lettered: today && own.lettered,
  };
}

export function salesInputOf(
  doc: PortalDoc,
  around: Around,
  options: VisitorOptions
): SalesInput {
  const words = pageWordsOf(doc, around.pictures, options);
  const cover = doc.cover ? (around.pictures[doc.cover.key] ?? null) : null;
  return {
    sections: words.sections,
    course: {
      title: doc.title,
      lede: null,
      kicker: null,
      heroImageUrl: words.firstPicture,
      coverImageUrl: cover,
      coverEngraving: coverEngravingAt(cover, doc.cover?.drawn),
      filmsAttached: { intro: !!doc.film, hero: false, reel: words.reel },
    },
    stages: stagesOf(doc, around),
    testimonials: words.testimonials,
    needs: words.needs,
    offer: offerOf(doc, around),
    orgName: around.orgName,
    lettered: words.lettered,
  };
}
