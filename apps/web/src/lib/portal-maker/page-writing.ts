/**
 * The words of a portal that are written straight on its page. A page marks
 * each of the creator's words with its place in the document
 * (`data-word="faq.2.answer"`); its name is the page's own `h1`. So a press on
 * the page leads to one text, and to no other.
 *
 * A number is the place in the DOCUMENT. Pages leave out what is empty, and
 * count it.
 */
import type { PortalDoc } from '@codex/shared-types';
import { romanOf } from '$lib/for-you/portal-path';
import * as m from '$paraglide/messages';
import { LIMIT } from './limits';
import type { PagePart } from './page-talk';

/** What the page is told of a text it may take letters for. */
export interface PageWord {
  text: string;
  /** What it is, read out. */
  label: string;
  /** What stands there while it is empty. */
  ask: string;
  limit: number;
  /** Enter begins a new line in it. */
  lines: boolean;
}
export type PageWords = Record<string, PageWord>;

interface Kind {
  label: (n: number) => string;
  ask?: () => string;
  limit: number;
  lines?: boolean;
}
const KINDS: Record<string, Kind> = {
  title: {
    label: m.portal_maker_about_name,
    ask: m.portal_maker_about_name_ask,
    limit: LIMIT.title,
  },
  line: {
    label: m.portal_maker_about_line,
    ask: m.portal_maker_about_line_ask,
    limit: LIMIT.line,
  },
  forYou: {
    label: m.portal_maker_page_for_you,
    ask: m.portal_maker_page_for_you_ask,
    limit: LIMIT.forYou,
    lines: true,
  },
  needs: {
    label: m.portal_maker_page_needs,
    ask: m.portal_maker_page_needs_ask,
    limit: LIMIT.needs,
  },
  after: {
    label: m.portal_maker_page_after,
    ask: m.portal_maker_page_after_ask,
    limit: LIMIT.after,
  },
  'guide.name': {
    label: m.portal_maker_page_guide_name,
    limit: LIMIT.guideName,
  },
  'guide.role': {
    label: m.portal_maker_page_guide_role,
    limit: LIMIT.guideRole,
  },
  'guide.words': {
    label: m.portal_maker_page_guide_words,
    ask: m.portal_maker_page_guide_words_ask,
    limit: LIMIT.guideWords,
  },
  'voices.text': {
    label: m.portal_maker_page_voice,
    ask: m.portal_maker_page_voice_ask,
    limit: LIMIT.voice,
  },
  'voices.by': { label: m.portal_maker_page_voice_by, limit: LIMIT.voiceBy },
  'faq.question': {
    label: m.portal_maker_page_question,
    limit: LIMIT.question,
  },
  'faq.answer': {
    label: m.portal_maker_page_answer,
    limit: LIMIT.answer,
    lines: true,
  },
  'stages.name': {
    label: (n) => m.portal_maker_path_name({ n: romanOf(n) }),
    limit: LIMIT.stage,
  },
  'stages.gloss': {
    label: (n) => m.portal_maker_path_gloss({ name: romanOf(n) }),
    ask: m.portal_maker_path_gloss_ask,
    limit: LIMIT.gloss,
  },
  'stages.about': {
    label: (n) => m.portal_maker_path_about({ name: romanOf(n) }),
    ask: m.portal_maker_path_about_ask,
    limit: LIMIT.about,
    lines: true,
  },
};

/** "faq.2.answer": the kind it is, and which of them. Null: it doesn't say. */
function read(key: string): { kind: string; n: number | null } {
  const [first = '', n = '', ...rest] = key.split('.');
  // A page that can't tell which of them it is says -1. That is no place.
  return /^\d+$/.test(n)
    ? { kind: [first, ...rest].join('.'), n: Number(n) }
    : { kind: key, n: null };
}

/** What holds the text, and under which name. Null when there is none such. */
function slotOf(
  doc: PortalDoc,
  key: string
): { on: Record<string, unknown>; as: string } | null {
  const { kind, n } = read(key);
  if (!KINDS[kind]) return null;
  const [first, field] = kind.split('.') as [keyof PortalDoc, string?];
  const held = doc[first] as unknown;
  if (typeof held === 'string') return { on: doc as never, as: first };
  if (Array.isArray(held)) {
    if (n === null || n >= held.length) return null;
    return field
      ? { on: held[n], as: field }
      : { on: held as never, as: `${n}` };
  }
  return field ? { on: held as Record<string, unknown>, as: field } : null;
}

const PART: Record<string, PagePart> = {
  title: 'start',
  line: 'start',
  forYou: 'why',
  needs: 'why',
};
/** The part it is written in. A page may say it somewhere else. */
export function partOfWord(key: string): PagePart {
  const [first = ''] = key.split('.');
  const { n } = read(key);
  return first === 'stages' ? `stage-${(n ?? 0) + 1}` : (PART[first] ?? first);
}

export function writeWord(doc: PortalDoc, key: string, text: string): void {
  const slot = slotOf(doc, key);
  if (slot) slot.on[slot.as] = text;
}

/** All there are, by their marks. */
export function wordsOn(doc: PortalDoc): PageWords {
  const rows = (of: 'voices' | 'faq' | 'stages', ...fields: string[]) =>
    doc[of].flatMap((_, n) => fields.map((field) => `${of}.${n}.${field}`));
  const keys = [
    'title',
    'line',
    'forYou',
    'needs',
    'guide.name',
    'guide.role',
    'guide.words',
    ...doc.after.map((_, n) => `after.${n}`),
    ...rows('voices', 'text', 'by'),
    ...rows('faq', 'question', 'answer'),
    ...rows('stages', 'name', 'gloss', 'about'),
  ];
  return Object.fromEntries(
    keys.flatMap((key): [string, PageWord][] => {
      const slot = slotOf(doc, key);
      if (!slot) return [];
      const { kind, n } = read(key);
      const { label, ask, limit, lines = false } = KINDS[kind];
      const name = label((n ?? 0) + 1);
      return [
        [
          key,
          {
            text: String(slot.on[slot.as] ?? ''),
            label: name,
            ask: ask?.() ?? name,
            limit,
            lines,
          },
        ],
      ];
    })
  );
}

/**
 * The document as the page gets it while `key` is written: emptied, a text
 * would go from under the hand, so its question stands in its place.
 */
export function asking(doc: PortalDoc, key: string): PortalDoc {
  const word = wordsOn(doc)[key];
  if (!word || word.text.trim()) return doc;
  const copy = structuredClone(doc);
  writeWord(copy, key, word.ask);
  return copy;
}

// ── On the page ──────────────────────────────────────────────────────────────

/** Where a text stands there, in order: a page may say one in pieces. */
export function piecesOf(root: ParentNode, key: string): Element[] {
  const all =
    key === 'title'
      ? [root.querySelector('h1')]
      : [...root.querySelectorAll(`[data-word="${CSS.escape(key)}"]`)];
  // One that is folded away has no place to write in.
  return all.filter((el) => !!el?.getClientRects().length) as Element[];
}

/** The text under a press, when it is one that may be written. */
export function wordUnder(on: Element, words: PageWords): string | null {
  const name = on.ownerDocument.querySelector('h1');
  const SAID = '[data-word], h1';
  // "Where you touch" writes a text twice in one place, in two inks, and names
  // the first. A press can be on the second.
  const said =
    on.closest<HTMLElement>(SAID) ??
    on.closest('.two')?.querySelector<HTMLElement>(SAID);
  const key = said?.dataset.word ?? (said && said === name ? 'title' : null);
  return key && key in words ? key : null;
}
