/**
 * What the page a portal uses shows of it, and what only that page asks. All
 * of it is worked out from the list of pages (`PORTAL_PAGES`): no page is named
 * here but today's, which is the only one of a space without a look of its own.
 */
import type {
  PortalChoice,
  PortalDoc,
  PortalPictureKept,
} from '@codex/shared-types';
import {
  PORTAL_PAGE_FIELDS,
  PORTAL_PAGES,
  type PortalPageCard,
  type PortalPageField,
  type PortalPageQuestion,
  TODAY_PAGE,
} from '@codex/validation/pure';
import { DRAWN_PAGES, drawnPageOf } from '$lib/portals/sales/drawn-pages';

const CARDS: readonly PortalPageCard[] = PORTAL_PAGES;
/** The page of this id; none while the list doesn't know it. */
export const cardFor = (id: string) => CARDS.find((card) => card.id === id);

/** The page that is drawn: the one that was chosen, or the one in its place. */
export const cardOf = (page: string): PortalPageCard =>
  cardFor(page === TODAY_PAGE ? page : drawnPageOf({ page })) ?? CARDS[0];

/** The pages to choose from, for a portal that uses this one. */
export const offeredWith = (page: string): PortalPageCard[] =>
  page === TODAY_PAGE
    ? [cardOf(page)]
    : DRAWN_PAGES.flatMap((id) => cardFor(id) ?? []);

// ── What it shows ────────────────────────────────────────────────────────────

const says = (words: string) => !!words.trim();
const HAS: Record<PortalPageField, (doc: PortalDoc) => boolean> = {
  line: (doc) => says(doc.line),
  cover: (doc) => !!doc.cover,
  film: (doc) => !!doc.film,
  forYou: (doc) => says(doc.forYou),
  after: (doc) => doc.after.some(says),
  needs: (doc) => says(doc.needs),
  guide: (doc) => [doc.guide.name, doc.guide.role, doc.guide.words].some(says),
  guidePicture: (doc) => !!doc.guide.picture,
  voices: (doc) => doc.voices.some(({ text }) => says(text)),
  faq: (doc) => doc.faq.some(({ question }) => says(question)),
  stageAbout: (doc) => doc.stages.some(({ about }) => says(about)),
  stagePicture: (doc) => doc.stages.some(({ picture }) => !!picture),
};
export const has = (doc: PortalDoc, field: PortalPageField): boolean =>
  HAS[field](doc);

/** Some of it only up to so many stages. */
export const shows = (
  card: PortalPageCard,
  field: PortalPageField,
  doc: Pick<PortalDoc, 'stages'>
): boolean =>
  card.shows.includes(field) &&
  doc.stages.length <= (card.upTo?.[field] ?? Number.POSITIVE_INFINITY);

/** What is filled in, and what this page has no place for. */
export const leftOutBy = (
  card: PortalPageCard,
  doc: PortalDoc
): PortalPageField[] =>
  PORTAL_PAGE_FIELDS.filter(
    (field) => has(doc, field) && !shows(card, field, doc)
  );

/** What none of these pages has a place for. */
export const leftOutByAll = (
  cards: readonly PortalPageCard[],
  doc: PortalDoc
): PortalPageField[] =>
  PORTAL_PAGE_FIELDS.filter(
    (field) => has(doc, field) && !cards.some((card) => shows(card, field, doc))
  );

/** Advice, never a refusal: it suits other numbers of stages than this one. */
export function misfitOf(
  { best }: PortalPageCard,
  { stages }: Pick<PortalDoc, 'stages'>
): { from: number; to: number; now: number } | null {
  const now = stages.length;
  // A portal that has none yet isn't made. There is nothing to advise.
  if (!best || !now || (now >= best.from && now <= best.to)) return null;
  return { ...best, now };
}

// ── What only it asks ────────────────────────────────────────────────────────

const isText = (value: PortalChoice) => typeof value === 'string';
const isList = (value: PortalChoice): value is unknown[] & PortalChoice =>
  Array.isArray(value);
/** The document takes any answer to any question; one of another kind is none. */
const FITS: Record<
  PortalPageQuestion['kind'],
  (value: PortalChoice) => boolean
> = {
  choice: isText,
  text: isText,
  film: isText,
  switch: (value) => typeof value === 'boolean',
  lines: (value) =>
    isList(value) && value.every((one) => typeof one === 'string'),
  rows: (value) =>
    isList(value) && value.every((one) => typeof one === 'object'),
  picture: (value) => typeof value === 'object' && !isList(value),
};

export type Row = { title: string; line: string };
type Answers = {
  choice: string;
  switch: boolean;
  text: string;
  lines: string[];
  rows: Row[];
  film: string | null;
  picture: Omit<PortalPictureKept, 'address'> | null;
};

const startOf = (question: PortalPageQuestion): PortalChoice => {
  if ('start' in question) return question.start;
  if (question.kind === 'text') return '';
  return question.kind === 'lines' || question.kind === 'rows' ? [] : null;
};

/** What was answered, or what it is until somebody answers. */
export function answerOf<Q extends PortalPageQuestion>(
  doc: Pick<PortalDoc, 'choices'>,
  card: PortalPageCard,
  question: Q
): Answers[Q['kind']] {
  const given = doc.choices[card.id]?.[question.key] ?? null;
  const fits = given !== null && FITS[question.kind](given);
  return (fits ? given : startOf(question)) as Answers[Q['kind']];
}

/** Kept under the page, so going to another one and back finds it again. */
export function answer(
  doc: Pick<PortalDoc, 'choices'>,
  card: PortalPageCard,
  key: string,
  value: PortalChoice
): void {
  doc.choices[card.id] = { ...doc.choices[card.id], [key]: value };
}

export const questionOf = (
  card: PortalPageCard,
  key: string
): PortalPageQuestion | undefined =>
  card.questions.find((question) => question.key === key);
