/**
 * A portal as today's builder keeps it, as the portal maker's document. PURE.
 *
 * Visitors go on seeing the page they have until its creator publishes from the
 * maker, so this must say exactly what that page says. It reads the page by the
 * page's own rules: today's (`salesPageOf`) or a drawn one's
 * (`portalDocumentOf`), which take the same words for different things.
 *
 * Every word is in one of two places. What the maker has a box for is there,
 * with its part left off where the creator had hidden it. All else of theirs is
 * in `oldWords`: titles of their own, parts no page shows, a second section of
 * a kind. Left behind are the words on buttons, which no page has shown since
 * the sales page changed, and our own starter sentences where no box holds them.
 */
import type {
  JourneyTestimonialView,
  OldPortalPage,
  OpenPortal,
  PortalChoice,
  PortalDoc,
  PortalOldWords,
  PortalPart,
  StoredPortal,
} from '@codex/shared-types';
import { extractPlainText } from '@codex/validation/pure';
import type { KitSection, SectionTypeId } from '$lib/page-builder/kit';
import { benefitsDefinition } from '$lib/page-builder/kit/blocks/benefits/definition';
import { faqDefinition } from '$lib/page-builder/kit/blocks/faq/definition';
import { heroDefinition } from '$lib/page-builder/kit/blocks/hero/definition';
import { instructorDefinition } from '$lib/page-builder/kit/blocks/instructor/definition';
import { previewDefinition } from '$lib/page-builder/kit/blocks/preview/definition';
import { pricingDefinition } from '$lib/page-builder/kit/blocks/pricing/definition';
import { problemDefinition } from '$lib/page-builder/kit/blocks/problem/definition';
import { testimonialsDefinition } from '$lib/page-builder/kit/blocks/testimonials/definition';
import { voices as voicesOf } from '$lib/page-builder/kit/blocks/testimonials/voices';
import { transformationDefinition } from '$lib/page-builder/kit/blocks/transformation/definition';
import { DEFINITIONS } from '$lib/page-builder/kit/model/catalog';
import {
  starterWordsIn,
  withoutStarterWords,
} from '$lib/page-builder/kit/model/starter-words';
import type {
  BlockDefinition,
  BlockField,
} from '$lib/page-builder/kit/model/types';
import { upgradePage } from '$lib/page-builder/kit/model/upgrade';
import { type Chapter, salesPageOf } from '$lib/portals/sales/chapters';
import { ROOM, said } from '$lib/portals/sales/document';

/** A single line up to this long is said large by the maker (`saidOf`). */
const LARGE = 140;

/** On buttons and beside them: no page shows them, and the maker has none. */
const ON_BUTTONS: ReadonlySet<string> = new Set([
  'ctaLabel',
  'note',
  'secondaryLabel',
  'secondaryHref',
  'watchLabel',
  'contactLabel',
  'contactHref',
  'offers',
]);
const TITLES: ReadonlySet<string> = new Set(['eyebrow', 'heading']);

const isShown = (section: KitSection) => section.enabled !== false;
const text = (value: string | null | undefined): string => value?.trim() ?? '';

/** One section, as it is read here. */
interface Part<P> {
  section: KitSection | null;
  /** It is on the page. */
  shown: boolean;
  /** All its words, and those that aren't our starter's. */
  all: P;
  own: P;
}

/**
 * Two texts as the maker's one box holds them: the first line is said large.
 * A text without a title begins on the second line where its first would be
 * taken for one. A drawn page says a short text large whichever it is.
 */
function twoParts(head: string, body: string, draws: boolean): string {
  const large = head.replace(/\s+/g, ' ');
  if (large) return body ? `${large}\n${body}` : large;
  const taken = body.includes('\n') || (!draws && body.length <= LARGE);
  return body && taken ? `\n${body}` : body;
}

export interface OldPageRead {
  doc: PortalDoc;
  /**
   * The kinds of part visitors see, in the creator's own order. Null on a drawn
   * page, whose order was never theirs.
   */
  parts: string[] | null;
}

/** @param draws Whether the space's pages are drawn ones, or today's. */
export function documentOfOldPage(
  old: OldPortalPage,
  draws: boolean
): OldPageRead {
  const { design, sections } = upgradePage(old);
  const course = { courseTitle: old.title };
  /** Which of a section's fields have a box in the document. */
  const placed = new Map<KitSection, readonly string[]>();
  const maybeOurs: string[] = [];

  /** The section of a kind that visitors see, else the first they don't. */
  function read<P extends object>(
    definition: BlockDefinition<P>,
    ...fields: (keyof P & string)[]
  ): Part<P> {
    const all = sections.filter(({ type }) => type === definition.type);
    const section = all.find(isShown) ?? all[0] ?? null;
    const props = section?.props ?? {};
    if (section) {
      placed.set(section, fields);
      maybeOurs.push(...starterSentences(definition, props, course));
    }
    return {
      section,
      shown: section !== null && isShown(section),
      all: definition.coerce(props),
      own: definition.coerce(withoutStarterWords(definition, props, course)),
    };
  }
  /** What it said is kept among the old words after all. */
  const giveUp = ({ section }: Part<object>, ...fields: string[]) => {
    if (!section) return;
    const still = placed.get(section)?.filter((f) => !fields.includes(f));
    placed.set(section, still ?? []);
  };

  const off = new Set<PortalPart>();
  const today: Record<string, PortalChoice> = {};
  const choose = (name: string, answer: PortalChoice) => {
    if (Array.isArray(answer) ? answer.length > 0 : answer)
      today[name] = answer;
  };

  // ── What it is, and who it is for ─────────────────────────────────────────

  const hero = read(heroDefinition, 'eyebrow', 'body');
  if (!hero.shown) giveUp(hero, 'eyebrow', 'body');
  const opening: Pick<typeof hero, 'all' | 'own'> = hero.shown
    ? hero
    : { all: {}, own: {} };
  const problem = read(problemDefinition, 'heading', 'body', 'points');
  const change = read(
    transformationDefinition,
    'beforeLabel',
    'afterLabel',
    'before',
    'after'
  );
  const lede = text(extractPlainText(old.lede));
  const kicker = text(old.kicker);
  const wrote = (part: { heading?: string; body?: string }) =>
    twoParts(text(part.heading), text(part.body), draws);

  let line = text(opening.all.body) || lede;
  let forYou = wrote(problem.all);
  let after = change.all.after ?? [];
  choose('over', text(opening.all.eyebrow) || kicker);

  if (!draws) {
    // Its signs go with it, though they are asked for elsewhere.
    if (!problem.shown && (forYou || problem.all.points?.length))
      off.add('why');
  } else {
    // As `portalDocumentOf` opens: our own sentences count for nothing there,
    // and without a section that says who it is for, a short line beside a
    // longer text makes the two of them.
    const short = text(opening.own.eyebrow) || kicker;
    const long = text(opening.own.body) || lede;
    const theirs = wrote(problem.own);
    const changes = !!change.own.after?.length;
    const asks = problem.shown && !!theirs;
    const splits = !asks && !!short && !!long;
    line = (splits ? short : long || short) || line;
    // Who it is for and what will be different are one part of these pages. So
    // where either is on it, what the creator had hidden of the other has no
    // place, and is an old word.
    if (asks || splits || (changes && change.shown)) {
      if (splits) forYou = twoParts('', long, true);
      else if (!problem.shown) forYou = '';
      if (!asks && theirs) giveUp(problem, 'heading', 'body');
      if (!change.shown) {
        giveUp(change, 'after');
        after = [];
      }
    } else if ((theirs && !problem.shown) || (changes && !change.shown)) {
      off.add('why');
    }
  }

  choose('signs', problem.all.points ?? []);
  choose('before', change.all.before ?? []);
  choose('nowTitle', text(change.all.beforeLabel));
  choose('afterTitle', text(change.all.afterLabel));
  if (change.section && !change.shown) today.turn = false;

  // ── What only today's page has ────────────────────────────────────────────

  const benefits = read(benefitsDefinition, 'items');
  choose(
    'feels',
    (benefits.all.items ?? []).map(({ title, detail }) => ({
      title: title ?? '',
      line: detail ?? '',
    }))
  );
  if (benefits.section && !benefits.shown) today.feel = false;
  const preview = read(previewDefinition);
  if (old.reel) {
    today.reel = old.reel;
    if (!preview.shown) today.reelOn = false;
  }
  const pricing = read(pricingDefinition, 'heading', 'body');
  if (pricing.shown) {
    choose('priceTitle', text(pricing.all.heading));
    choose('priceText', text(pricing.all.body));
  } else giveUp(pricing, 'heading', 'body');
  choose('world', design.world ?? null);
  choose('lettered', design.lettered === true);

  // ── The guide, what people said, the questions ────────────────────────────

  const instructor = read(
    instructorDefinition,
    'name',
    'role',
    'quote',
    'body',
    'credentials'
  );
  const guided =
    instructor.shown && !!text((draws ? instructor.own : instructor.all).name);
  // What the course says of its guide is not on the page, so it is taken only
  // where the page has none, and then left off.
  const fromCourse = guided ? null : old.guide;
  const story = text(instructor.all.body) || text(fromCourse?.bio);
  const quote =
    text((draws ? instructor.own : instructor.all).quote) ||
    // A drawn page says the beginning of the story where there is no such line.
    (draws && text(instructor.own.body)
      ? said(text(instructor.own.body), ROOM.guide).say
      : text(instructor.all.quote) || text(fromCourse?.quote));
  const guide: PortalDoc['guide'] = {
    name: text(instructor.all.name) || text(fromCourse?.name),
    role: text(instructor.all.role),
    words: quote,
    picture: old.guide.picture,
  };
  choose('story', story);
  choose('credentials', instructor.all.credentials ?? []);
  if (!guided && (guide.name || guide.role || guide.words || story))
    off.add('guide');

  const testimonials = read(testimonialsDefinition, 'items');
  const voices = voicesOf(
    old.voices.map(asTestimonial),
    testimonials.all.items
  ).map(({ quote, name, detail }) => ({
    text: quote,
    by: [name, detail].filter(Boolean).join(', '),
  }));
  if (voices.length && !testimonials.shown) off.add('voices');

  const asked = read(faqDefinition, 'items');
  const faq = (asked.all.items ?? []).map(({ question, answer }) => ({
    question: question ?? '',
    answer: answer ?? '',
  }));
  if (faq.length && !asked.shown) off.add('faq');

  // ── Pictures and films ────────────────────────────────────────────────────

  const { media } = opening.all;
  // Today's page shows its first picture alone where there is no cover.
  const takes = !old.cover && old.firstPicture && !draws;

  const doc: PortalDoc = {
    title: old.title,
    line,
    forYou,
    after,
    needs: '',
    guide,
    voices,
    faq,
    off: [...off],
    page: design.page ?? null,
    choices: {
      ...(Object.keys(today).length > 0 ? { today } : {}),
      // The one answer of the old page that another page asks for too.
      ...(design.world ? { through: { world: design.world } } : {}),
    },
    cover: takes ? { ...old.firstPicture, drawn: null } : old.cover,
    firstPicture: takes ? null : old.firstPicture,
    // The clip plays where there is no film, unless the page was told not to.
    film:
      old.intro ?? (media === 'image' || media === 'none' ? null : old.clip),
    searchWords: {
      title: text(old.seo?.title),
      line: text(old.seo?.description),
    },
    stages: old.stages,
    price: old.price,
    ours: [],
    oldWords: [],
  };
  const inBoxes = sentencesIn(doc);
  doc.ours = [...new Set(maybeOurs)].filter((sentence) =>
    inBoxes.has(sentence)
  );
  doc.oldWords = sections.flatMap((section) =>
    oldWordsOf(section, placed.get(section) ?? [], old.title)
  );
  return { doc, parts: draws ? null : partsOf(old, sections) };
}

const asTestimonial = (
  { quote, name, context }: OldPortalPage['voices'][number],
  sortOrder: number
): JourneyTestimonialView => ({
  id: String(sortOrder),
  quote,
  authorName: name,
  authorContext: context,
  sortOrder,
});

// ── Our own sentences ───────────────────────────────────────────────────────

const isWords = ({ control }: BlockField) =>
  control === 'text' || control === 'textarea';

/** The words in one item of a list: a line, or each of an item's texts. */
function wordsInItem(field: BlockField, item: unknown): string[] {
  if (typeof item === 'string') return [item.trim()].filter(Boolean);
  if (typeof item !== 'object' || item === null) return [];
  return (field.itemFields ?? []).filter(isWords).flatMap(({ key }) => {
    const value = (item as Record<string, unknown>)[key];
    return typeof value === 'string' && value.trim() ? [value.trim()] : [];
  });
}

/** Its starter's sentences that stand in it still, as the page says them. */
function starterSentences(
  definition: BlockDefinition<object>,
  props: Record<string, unknown>,
  course: { courseTitle: string }
): string[] {
  const { fields, items } = starterWordsIn(definition, props, course);
  const all = definition.coerce(props) as Record<string, unknown>;
  return [
    ...fields.flatMap((key) =>
      typeof all[key] === 'string' ? [(all[key] as string).trim()] : []
    ),
    ...definition.fields.flatMap((field) =>
      (items[field.key] ?? []).flatMap((at) => {
        const item = (props[field.key] as unknown[])[at];
        const read = definition.coerce({ [field.key]: [item] }) as Record<
          string,
          unknown[] | undefined
        >;
        return wordsInItem(field, read[field.key]?.[0]);
      })
    ),
  ];
}

/** Every text a box holds. "Who it is for" holds two. */
function sentencesIn(doc: PortalDoc): ReadonlySet<string> {
  const { line, forYou, after, guide, voices, faq, choices } = doc;
  const found = new Set<string>();
  const walk = (value: unknown): void => {
    if (typeof value === 'string') found.add(value.trim());
    else if (typeof value === 'object' && value !== null)
      Object.values(value).forEach(walk);
  };
  const at = forYou.indexOf('\n');
  const said = at < 0 ? [forYou] : [forYou.slice(0, at), forYou.slice(at + 1)];
  walk([line, said, after, guide, voices, faq, choices]);
  return found;
}

// ── What has no box ─────────────────────────────────────────────────────────

function oldWordsOf(
  section: KitSection,
  placed: readonly string[],
  title: string
): PortalOldWords[] {
  const definition = DEFINITIONS[section.type] as BlockDefinition<object>;
  const own = definition.coerce(
    withoutStarterWords(definition, section.props ?? {}, { courseTitle: title })
  ) as Record<string, unknown>;
  const words: PortalOldWords[] = [];
  const keep = (key: string, value: string) => {
    if (value && value !== title.trim())
      words.push({ part: section.type, title: TITLES.has(key), text: value });
  };
  for (const field of definition.fields) {
    const { key } = field;
    if (ON_BUTTONS.has(key) || placed.includes(key)) continue;
    const value = own[key];
    if (isWords(field) && typeof value === 'string') keep(key, value.trim());
    else if (Array.isArray(value))
      for (const item of value) keep(key, wordsInItem(field, item).join('\n'));
  }
  return words;
}

// ── What visitors see ───────────────────────────────────────────────────────

const KIND: Record<Chapter['kind'], SectionTypeId> = {
  film: 'hero',
  ache: 'problem',
  turn: 'transformation',
  stage: 'curriculum',
  feel: 'benefits',
  reel: 'preview',
  guide: 'instructor',
  proof: 'testimonials',
  faq: 'faq',
  price: 'pricing',
};

/** Asked of the page itself, so it is what visitors see and nothing else. */
function partsOf(old: OldPortalPage, sections: KitSection[]): string[] {
  const { chapters } = salesPageOf({
    sections,
    course: {
      title: old.title,
      lede: old.lede,
      kicker: old.kicker,
      heroImageUrl: null,
      coverImageUrl: null,
      coverEngraving: null,
      filmsAttached: {
        intro: !!old.intro,
        hero: !!old.clip,
        reel: !!old.reel,
      },
    },
    stages: old.stages.map(({ id, name, gloss }, sortOrder) => ({
      id,
      name,
      gloss,
      sortOrder,
      practices: [],
    })),
    testimonials: old.voices.map(asTestimonial),
    offer: null,
    orgName: '',
  });
  return [...new Set(chapters.map(({ kind }) => KIND[kind]))];
}

// ── A portal, opened ────────────────────────────────────────────────────────

/** What the worker answers, as the maker is given it. */
export function openPortalOf(
  { oldPage, ...stored }: StoredPortal,
  draws: boolean
): OpenPortal {
  if (!oldPage) return { ...stored, oldParts: null };
  const { doc, parts } = documentOfOldPage(oldPage, draws);
  // Of one that was never public nothing is live: it is all still being written.
  return oldPage.wasPublic
    ? { ...stored, live: doc, oldParts: parts }
    : { ...stored, draft: stored.draft ?? doc, oldParts: parts };
}

/**
 * The document of a copy: as the first is being written, under a name of its
 * own. Its stages are new ones, for people's places hang on a stage. It has no
 * price, which is always set on purpose, and the old words stay with the first.
 */
export function copyOf(portal: OpenPortal): PortalDoc | null {
  const doc = portal.draft ?? portal.live;
  if (!doc) return null;
  return {
    ...doc,
    title: `${doc.title.trim().slice(0, 480) || 'Untitled'} (copy)`,
    stages: doc.stages.map((stage) => ({
      ...stage,
      id: crypto.randomUUID(),
    })),
    price: { once: null, monthly: null, yearly: null, memberships: [] },
    oldWords: [],
  };
}
