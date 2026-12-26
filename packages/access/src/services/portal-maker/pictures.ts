/** Where a portal's pictures are, and which of them a save lets go of. */
import type { DraftPicture } from '@codex/image-processing';
import type { PortalDoc } from '@codex/shared-types';

/** What a page asks for that no other does, whatever kind each answer is. */
export const answersOf = (doc: Pick<PortalDoc, 'choices'>) =>
  Object.values(doc.choices).flatMap((page) => Object.values(page));

/** Every picture a document names, and the drawings of its cover. */
export function picturesOf(doc: PortalDoc): DraftPicture[] {
  const named: DraftPicture[] = [];
  if (doc.cover) {
    const { key, drawn } = doc.cover;
    named.push({ place: 'cover', key });
    if (drawn) named.push({ place: 'drawing', key, word: drawn });
  }
  if (doc.firstPicture)
    named.push({ place: 'first', key: doc.firstPicture.key });
  if (doc.guide.picture)
    named.push({ place: 'guide', key: doc.guide.picture.key });
  for (const { id, picture } of doc.stages)
    if (picture) named.push({ place: 'stage', key: picture.key, stage: id });
  for (const answer of answersOf(doc))
    if (answer && typeof answer === 'object' && !Array.isArray(answer))
      named.push({ place: 'choice', key: answer.key });
  return named;
}

const nameOf = (picture: DraftPicture) =>
  picture.place === 'drawing' ? `${picture.key} ${picture.word}` : picture.key;

/** The pictures the last document named and this one doesn't. */
export function letGo(
  before: PortalDoc | null,
  after: PortalDoc | null
): DraftPicture[] {
  if (!before) return [];
  const kept = new Set((after ? picturesOf(after) : []).map(nameOf));
  return picturesOf(before).filter((picture) => !kept.has(nameOf(picture)));
}

/**
 * The size each is asked for in: what the page that draws it starts from. The
 * web finds the others beside it.
 */
const SIZE = {
  cover: 'md',
  choice: 'md',
  first: 'lg',
  guide: 'lg',
  stage: 'lg',
} as const;

export function addressOf(
  place: keyof typeof SIZE,
  key: string,
  pictureBase: string | undefined
): string | null {
  return pictureBase ? `${pictureBase}/${key}/${SIZE[place]}.webp` : null;
}

/** The address of each picture these documents name, by its key. */
export function addressesOf(
  documents: readonly (PortalDoc | null)[],
  pictureBase: string | undefined
): Record<string, string> {
  const addresses: Record<string, string> = {};
  for (const doc of documents) {
    if (!doc) continue;
    for (const { place, key } of picturesOf(doc)) {
      if (place === 'drawing') continue;
      const address = addressOf(place, key, pictureBase);
      if (address) addresses[key] = address;
    }
  }
  return addresses;
}
