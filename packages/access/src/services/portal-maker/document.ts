/** A portal's document: an empty one, and what one names. */
import type { PortalDoc, PortalPicture } from '@codex/shared-types';
import { uuidSchema } from '@codex/validation';
import { readStillFolderName } from '@codex/validation/pure';
import { answersOf } from './pictures';

export const emptyDocument = (title: string): PortalDoc => ({
  title,
  line: '',
  forYou: '',
  after: [],
  needs: '',
  guide: { name: '', role: '', words: '', picture: null },
  voices: [],
  faq: [],
  off: [],
  page: null,
  choices: {},
  cover: null,
  firstPicture: null,
  film: null,
  searchWords: { title: '', line: '' },
  stages: [],
  price: { once: null, monthly: null, yearly: null, memberships: [] },
  payWords: { ways: {}, best: null, note: '' },
  ours: [],
  oldWords: [],
});

/**
 * The media ids it names: the film it opens with, and those among its page's
 * own answers. A film is an id as a string there, so any other text that is
 * one is asked for too, and simply isn't found.
 */
export function filmsOf(doc: Pick<PortalDoc, 'film' | 'choices'>): string[] {
  const answers = answersOf(doc).filter(
    (answer): answer is string =>
      typeof answer === 'string' && uuidSchema.safeParse(answer).success
  );
  return [...new Set(doc.film ? [doc.film, ...answers] : answers)];
}

export const piecesOf = (doc: Pick<PortalDoc, 'stages'>): string[] =>
  doc.stages.flatMap(({ practices }) =>
    practices.map(({ content }) => content)
  );

/** A stored picture with its size, which its folder is named for since sizes were kept. */
export function pictureOf(key: string | null): PortalPicture | null {
  if (!key) return null;
  const size = readStillFolderName(key.slice(key.lastIndexOf('/') + 1));
  return { key, w: size?.width ?? null, h: size?.height ?? null };
}
