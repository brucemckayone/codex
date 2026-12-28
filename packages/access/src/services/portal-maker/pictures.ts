/** Where a portal's pictures are, and which of them a save lets go of. */
import type { DraftPicture } from '@codex/image-processing';
import type { PortalDoc } from '@codex/shared-types';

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

/** What a page asks for that no other does, whatever kind each answer is. */
export const answersOf = (doc: Pick<PortalDoc, 'choices'>) =>
  Object.values(doc.choices).flatMap((page) => Object.values(page));

/** A picture where a document names it, which says what size it is drawn in. */
interface NamedPicture extends DraftPicture {
  place: keyof typeof SIZE;
}

/** Every picture a document names, and the drawings of its cover. */
export function picturesOf(doc: PortalDoc): NamedPicture[] {
  const named: NamedPicture[] = [];
  const name = (place: keyof typeof SIZE, picture: { key: string } | null) => {
    if (picture) named.push({ place, key: picture.key });
  };
  name('cover', doc.cover);
  if (doc.cover?.drawn)
    named.push({ place: 'cover', key: doc.cover.key, word: doc.cover.drawn });
  name('first', doc.firstPicture);
  name('guide', doc.guide.picture);
  for (const { picture } of doc.stages) name('stage', picture);
  for (const answer of answersOf(doc))
    if (answer && typeof answer === 'object' && !Array.isArray(answer))
      name('choice', answer);
  return named;
}

const nameOf = ({ key, word }: DraftPicture) => (word ? `${key} ${word}` : key);

/** The pictures the last document named and this one doesn't. */
export function letGo(
  before: PortalDoc | null,
  after: PortalDoc | null
): DraftPicture[] {
  if (!before) return [];
  const kept = new Set((after ? picturesOf(after) : []).map(nameOf));
  return picturesOf(before).filter((picture) => !kept.has(nameOf(picture)));
}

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
    for (const { place, key, word } of picturesOf(doc)) {
      if (word) continue;
      const address = addressOf(place, key, pictureBase);
      if (address) addresses[key] = address;
    }
  }
  return addresses;
}
