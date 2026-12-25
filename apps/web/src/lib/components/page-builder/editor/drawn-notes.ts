/**
 * What the builder says of a section that its space's Drawn page prints
 * otherwise than today's: our starter words are left out there, and some
 * sections have no place there yet. A creator would find out only by looking.
 *
 * It says only what is true of each. What that page prints is its own list
 * (`printed`), and which words are the starter's is the kit's rule: neither is
 * worked out here. Nothing to say is nothing said: a hidden section, or one
 * that page would not print and nobody has written.
 */
import { mayChooseLook } from '$lib/look/look';
import { DEFINITIONS, type KitSection } from '$lib/page-builder/kit';
import {
  isSectionTypeId,
  type SectionTypeId,
} from '$lib/page-builder/kit/model/ids';
import { starterWordsIn } from '$lib/page-builder/kit/model/starter-words';
import * as m from '$paraglide/messages';

/**
 * What the Drawn page prints, by a section's fields. An empty list: the part
 * is there, from the portal itself, and not these words. A type left out has
 * no place there.
 */
export type PrintedFields = Partial<Record<SectionTypeId, readonly string[]>>;

export type DrawnNote =
  /** `boxes`: the ones still holding starter words; null when all of it is. */
  | { readonly kind: 'unwritten'; readonly boxes: readonly string[] | null }
  | { readonly kind: 'no-place'; readonly of: 'part' | 'words' }
  /** The part is left out for want of one box: its label. */
  | { readonly kind: 'needs'; readonly box: string };

/** The box a part is left out without, however much else is in it. */
const NEEDS: Partial<Record<SectionTypeId, string>> = { instructor: 'name' };

/** Whether a field holds anything to read. */
const filled = (value: unknown): boolean =>
  typeof value === 'string'
    ? value.trim() !== ''
    : Array.isArray(value) && value.length > 0;

/**
 * The note of each section that has one, by its id. None in a space that may
 * not choose its look (`slug`): it has no Drawn page to speak of.
 */
export function drawnNotes(
  slug: string | null | undefined,
  sections: readonly KitSection[],
  courseTitle: string,
  printed: PrintedFields
): ReadonlyMap<string, DrawnNote> {
  const notes = new Map<string, DrawnNote>();
  if (!mayChooseLook(slug)) return notes;
  const placed = new Set<SectionTypeId>();
  for (const { id, type, enabled, props } of sections) {
    if (enabled === false || !isSectionTypeId(type)) continue;
    // That page has one place for each: the first that is not hidden takes it.
    const fields = placed.has(type) ? undefined : printed[type];
    placed.add(type);

    const definition = DEFINITIONS[type];
    const words = starterWordsIn(definition, props, { courseTitle });
    if (!fields) {
      if (words.written) notes.set(id, { kind: 'no-place', of: 'part' });
      continue;
    }
    const isOurs = (key: string) =>
      words.fields.includes(key) || words.items[key] !== undefined;
    const labels = (keys: readonly string[]) =>
      definition.fields
        .filter(({ key }) => keys.includes(key))
        .map(({ label }) => label);

    const needs = NEEDS[type];
    if (needs && words.written && (isOurs(needs) || !filled(props[needs]))) {
      notes.set(id, { kind: 'needs', box: labels([needs])[0] });
      continue;
    }
    const ours = fields.filter(isOurs);
    if (ours.length > 0) {
      notes.set(id, {
        kind: 'unwritten',
        boxes: words.untouched ? null : labels(ours),
      });
      continue;
    }
    if (words.written && !fields.some((key) => filled(props[key]))) {
      notes.set(id, { kind: 'no-place', of: 'words' });
    }
  }
  return notes;
}

/** The sections that are nothing but starter words, which the list marks. */
export function unwrittenIds(
  notes: ReadonlyMap<string, DrawnNote>
): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const [id, note] of notes) {
    if (note.kind === 'unwritten' && !note.boxes) ids.add(id);
  }
  return ids;
}

/** The note in words, for the section's own panel. */
export function drawnNoteWords(note: DrawnNote, drawn: boolean): string {
  if (note.kind === 'unwritten') {
    return note.boxes
      ? m.studio_drawn_note_some({ boxes: note.boxes.join(', ') })
      : m.studio_drawn_note_all();
  }
  if (note.kind === 'needs')
    return m.studio_drawn_note_needs({ box: note.box });
  const said =
    note.of === 'part'
      ? [m.studio_drawn_note_no_part(), m.studio_drawn_note_no_part_today()]
      : [m.studio_drawn_note_no_words(), m.studio_drawn_note_no_words_today()];
  // A Drawn space has no visitors on today's page to show it to.
  return drawn ? said[0] : said.join(' ');
}
