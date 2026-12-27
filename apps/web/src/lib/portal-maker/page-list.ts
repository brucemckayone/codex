/**
 * The parts of the page a portal uses, in the order a visitor meets them:
 * which of them can be left off, which have nothing in them, and where their
 * words are written.
 */
import type { PortalDoc, PortalPart } from '@codex/shared-types';
import {
  type PortalPageCard,
  type PortalPageField,
  TODAY_PAGE,
} from '@codex/validation/pure';
import { romanOf } from '$lib/for-you/portal-path';
import * as m from '$paraglide/messages';
import { answer, answerOf, has, questionOf, shows } from './page-cards';
import type { PagePart } from './page-talk';
import type { MakerStep } from './row-words';

export interface PagePlace {
  /** Its name in the page's own terms, and where the page is brought to. */
  id: PagePart;
  name: string;
  /** Null for a part that every page has. */
  on: boolean | null;
  /** Said of one that no visitor sees though it isn't left off; '' otherwise. */
  missing: string;
  /** The step where its words are written, when it isn't this one. */
  step: MakerStep | null;
  /** The document's own fields that are written here. */
  fields: PortalPageField[];
  /** The page's own questions that belong here. */
  asks: string[];
}

/** Where today's page's own questions stand. What isn't here is about its look. */
const AT: Record<string, string[]> = {
  start: ['over'],
  why: ['signs'],
  after: ['nowTitle', 'before', 'afterTitle'],
  feel: ['feels'],
  reel: ['reel'],
  guide: ['story', 'credentials'],
  price: ['priceTitle', 'priceText'],
};
/** The switches of the parts only today's page can leave off. */
const SWITCH: Record<string, string> = {
  after: 'turn',
  feel: 'feel',
  reel: 'reelOn',
};
const PLACED = new Set([...Object.values(AT).flat(), ...Object.values(SWITCH)]);
export const looksOf = (card: PortalPageCard) =>
  card.questions.filter(({ key }) => !PLACED.has(key));

const COMMON: readonly PortalPart[] = ['why', 'guide', 'voices', 'faq'];
const isCommon = (id: string): id is PortalPart =>
  COMMON.includes(id as PortalPart);

const NAMES: Record<string, () => string> = {
  start: m.portal_maker_page_part_start,
  why: m.portal_maker_page_part_why,
  after: m.portal_maker_page_part_turn,
  feel: m.portal_maker_page_part_feel,
  reel: m.portal_maker_page_part_reel,
  guide: m.portal_maker_page_part_guide,
  voices: m.portal_maker_page_part_voices,
  price: m.portal_maker_page_part_price,
  faq: m.portal_maker_page_part_faq,
};
/** A part by its name, for one that has no stage in it. */
export const partName = (id: string): string => NAMES[id]?.() ?? '';
const FIELDS: Record<string, PortalPageField[]> = {
  why: ['forYou', 'after', 'needs'],
  guide: ['guide', 'guidePicture'],
  voices: ['voices'],
  faq: ['faq'],
};
const TODAY_FIELDS: Record<string, PortalPageField[]> = {
  ...FIELDS,
  why: ['forYou', 'needs'],
  after: ['after'],
};
const STEPS: Record<string, MakerStep> = { start: 'about', price: 'price' };

const isAnswered = (
  doc: PortalDoc,
  card: PortalPageCard,
  key: string
): boolean => {
  const question = questionOf(card, key);
  const given = question && answerOf(doc, card, question);
  return Array.isArray(given) ? given.length > 0 : !!given;
};

function missingFrom(
  doc: PortalDoc,
  card: PortalPageCard,
  { id, fields, asks }: Pick<PagePlace, 'id' | 'fields' | 'asks'>
): string {
  // The page says nothing of a guide it can't name.
  if (id === 'guide' && !doc.guide.name.trim() && has(doc, 'guide'))
    return m.portal_maker_page_needs_guide_name();
  if (id === 'guide' && !doc.guide.name.trim())
    return m.portal_maker_page_unwritten();
  // A title alone is no part: it stands over lines.
  const own = asks.filter((key) => !/Title$/.test(key));
  const written =
    fields.some((field) => has(doc, field)) ||
    own.some((key) => isAnswered(doc, card, key));
  return written ? '' : m.portal_maker_page_unwritten();
}

export function placesOf(doc: PortalDoc, card: PortalPageCard): PagePlace[] {
  const today = card.id === TODAY_PAGE;
  const order = today
    ? [
        'start',
        'why',
        'after',
        'stages',
        'feel',
        'reel',
        'guide',
        'voices',
        'faq',
        'price',
      ]
    : ['start', 'why', 'stages', 'guide', 'voices', 'price', 'faq'];
  return order.flatMap((id): PagePlace[] => {
    if (id === 'stages')
      return doc.stages.map((stage, i) => {
        const n = romanOf(i + 1);
        const name = stage.name.trim();
        return {
          id: `stage-${i + 1}`,
          name: name
            ? m.portal_maker_page_part_stage({ n, name })
            : m.portal_maker_path_stage({ n }),
          on: null,
          missing: '',
          step: 'path',
          fields: [],
          asks: [],
        };
      });
    const asks = today ? (AT[id] ?? []) : [];
    const fields = ((today ? TODAY_FIELDS : FIELDS)[id] ?? []).filter((field) =>
      shows(card, field, doc)
    );
    const step = STEPS[id] ?? null;
    if (!step && !fields.length && !asks.length) return [];
    const place = { id, fields, asks };
    const by = SWITCH[id];
    const question = by ? questionOf(card, by) : undefined;
    return [
      {
        ...place,
        name: NAMES[id](),
        on: isCommon(id)
          ? !doc.off.includes(id)
          : question
            ? !!answerOf(doc, card, question)
            : null,
        missing: step ? '' : missingFrom(doc, card, place),
        step,
      },
    ];
  });
}

/** Leave a part off, or put it back. Its words are kept. */
export function letOn(
  doc: PortalDoc,
  card: PortalPageCard,
  id: string,
  on: boolean
): void {
  if (isCommon(id)) {
    const others = doc.off.filter((part) => part !== id);
    doc.off = on ? others : [...others, id];
  } else if (SWITCH[id]) answer(doc, card, SWITCH[id], on);
}

/** Where a part of the page is in this list: some pages say two of them apart. */
export function placeAt(
  places: readonly PagePlace[],
  part: PagePart
): PagePlace | null {
  const id = part === 'title' ? 'start' : part;
  return (
    places.find((place) => place.id === id) ??
    (id === 'after'
      ? (places.find((place) => place.id === 'why') ?? null)
      : null)
  );
}
