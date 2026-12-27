/**
 * Which words in a section are still the ones its starter gave it: real
 * sentences, saved like any others, that nobody chose. PURE. One rule, for
 * every page that leaves them out and for the builder that says so.
 *
 * It is careful in one direction. Printing a starter's words is a blemish;
 * leaving out a creator's own would lose them without a word. So where the two
 * can't be told apart, they are the creator's.
 *
 * - A sentence changed by one word is theirs. Only spaces and the shape of
 *   quote marks are overlooked.
 * - A starter made of the creator's own words is theirs: the hero's title, and
 *   its line where the portal has one.
 * - Many starters hold the portal's title, and a page keeps the title it was
 *   made with. So the sentence is matched round it, whatever it was, where
 *   enough of the sentence is ours ({@link OURS_ENOUGH}). "Start gently" also
 *   fits "Start {title}": a short one counts for an old title only when the
 *   rest of its section is plainly still the starter's.
 * - A plain heading ("Questions, answered") is right above a creator's own
 *   words too, so it counts only when nothing else in its section is theirs.
 *
 * It takes a section's definition, not its type: a page that draws four types
 * must not download the catalogue of all of them.
 */
import { earlierStarters } from './starter-words-earlier';
import type { BlockDefinition, BlockField } from './types';

export interface StarterWords {
  /** The text fields that are still the starter's, by key. */
  readonly fields: readonly string[];
  /** The items that are, by their list's key: their places in the saved list. */
  readonly items: Readonly<Record<string, readonly number[]>>;
  /** Whether there are such words and nothing at all of the creator's. */
  readonly untouched: boolean;
  /** Whether anything in it is the creator's: words, a picture or a link. */
  readonly written: boolean;
}

type Props = Readonly<Record<string, unknown>>;
type Definition = Pick<
  BlockDefinition<object>,
  'type' | 'fields' | 'starter' | 'coerce'
>;

/** Stands where the title was. A private-use character: no title holds it. */
const HOLE = '\uE000';

/** With this many of our words round it, a title of any kind is no accident. */
const OURS_ENOUGH = 6;

const HEADINGS: ReadonlySet<string> = new Set([
  'eyebrow',
  'heading',
  'beforeLabel',
  'afterLabel',
]);

/** A problem's heading is a claim about the reader, not a name for a list. */
const isPlainHeading = (type: string, key: string): boolean =>
  HEADINGS.has(key) && type !== 'problem';

const isWords = ({ control }: BlockField): boolean =>
  control === 'text' || control === 'textarea';

/** The same words, however their spaces and quote marks were typed. */
const fold = (value: unknown): string =>
  typeof value === 'string'
    ? value
        .normalize('NFC')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/\s+/g, ' ')
        .trim()
    : '';

/** `firm`: it is the starter's. `loose`: it may only look like it. */
type Match = 'firm' | 'loose' | null;

/** One starter's sentence, asked of a text already folded. */
function matcher(sentence: string, title: string): (text: string) => Match {
  const [before, after, ...more] = fold(sentence).split(HOLE);
  if (after === undefined) return (text) => (text === before ? 'firm' : null);
  const ours = `${before} ${after} ${more.join(' ')}`;
  // Only the title: those are the creator's words.
  if (!/[\p{L}\p{N}]/u.test(ours)) return () => null;
  const enough = ours.split(' ').filter(Boolean).length >= OURS_ENOUGH;
  return (text) => {
    if (title && text === [before, after, ...more].join(title)) return 'firm';
    if (more.length > 0 || !text.startsWith(before) || !text.endsWith(after)) {
      return null;
    }
    const held = text.slice(before.length, text.length - after.length);
    // Something written round today's title is not an older title.
    if (held.trim() === '' || (title && held.includes(title))) return null;
    return enough ? 'firm' : 'loose';
  };
}

/** Every version of a starter: with the hole, and as this portal was given it. */
function versionsOf(definition: Definition, title: string): Props[] {
  const { type, starter, coerce } = definition;
  const make = [
    (courseTitle: string) =>
      starter({ courseTitle, courseLede: null }) as Props,
    ...earlierStarters(type),
  ];
  return make.flatMap((version) => {
    if (!title) return [version(HOLE)];
    // Read back through `coerce`, a sentence with a long title is cut short.
    const read = coerce({ ...version(title) }) as Props;
    return [version(HOLE), dropTitle(read, title)];
  });
}

/** Words that are the title and nothing else, cut short or not, are theirs. */
function dropTitle(props: Props, title: string): Props {
  return Object.fromEntries(
    Object.entries(props).filter(
      ([, value]) => fold(value) === '' || !title.startsWith(fold(value))
    )
  );
}

const listOf = (props: Props, key: string): readonly unknown[] => {
  const value = props[key];
  return Array.isArray(value) ? value : [];
};

const asProps = (value: unknown): Props =>
  typeof value === 'object' && value !== null ? (value as Props) : {};

const isSet = (value: unknown): boolean =>
  typeof value === 'string' ? value.trim() !== '' : value != null;

/** Something of the creator's that is not words: a picture, a link. */
const isTheirs = (field: BlockField, props: Props): boolean =>
  (field.control === 'image' || field.control === 'url') &&
  isSet(props[field.key]);

const best = (matches: readonly Match[]): Match =>
  matches.find((m) => m === 'firm') ??
  matches.find((m) => m === 'loose') ??
  null;

/** Which of a section's words are still its starter's. */
export function starterWordsIn(
  definition: Definition,
  props: Props,
  course: { readonly courseTitle: string | null | undefined }
): StarterWords {
  const title = fold(course.courseTitle);
  const versions = versionsOf(definition, title);

  /** One text against that field in every version. */
  const matchText = (key: string, text: string): Match =>
    best(
      versions
        .map((version) => version[key])
        .filter((sentence) => typeof sentence === 'string')
        .map((sentence) => matcher(sentence as string, title)(text))
    );

  /** One item against every item its list started with: they can be moved. */
  const matchItem = (list: BlockField, item: unknown): Match => {
    const words = list.itemFields?.filter(isWords).map((field) => field.key);
    const started = versions.flatMap((version) => listOf(version, list.key));
    return best(
      started.map((start) => {
        const pairs = words
          ? words.map((key) => [asProps(start)[key], asProps(item)[key]])
          : [[start, item]];
        const each = pairs
          .filter(([mine, theirs]) => fold(mine) !== '' || fold(theirs) !== '')
          .map(([mine, theirs]) =>
            typeof mine === 'string' ? matcher(mine, title)(fold(theirs)) : null
          );
        if (each.length === 0 || each.includes(null)) return null;
        return best(each);
      })
    );
  };

  const fields: string[] = [];
  const headings: { key: string; match: Match }[] = [];
  const items: Record<string, number[]> = {};
  let theirs = false;
  let firm = false;

  for (const field of definition.fields) {
    const { key } = field;
    if (isWords(field)) {
      const text = fold(props[key]);
      if (text === '') continue;
      const match = matchText(key, text);
      if (match && isPlainHeading(definition.type, key)) {
        headings.push({ key, match });
      } else if (match === 'firm') {
        fields.push(key);
        firm = true;
      } else {
        theirs = true;
      }
    } else if (field.control === 'list' || field.control === 'items') {
      listOf(props, key).forEach((item, at) => {
        if (isBlank(field, item)) return;
        if (matchItem(field, item) === 'firm') {
          items[key] = [...(items[key] ?? []), at];
          firm = true;
          // Its words are ours, and a picture put with them is not.
          if (field.itemFields?.some((f) => isTheirs(f, asProps(item)))) {
            theirs = true;
          }
        } else {
          theirs = true;
        }
      });
    } else if (isTheirs(field, props)) {
      theirs = true;
    }
  }

  if (!theirs) {
    firm ||= headings.some(({ match }) => match === 'firm');
    for (const { key, match } of headings) {
      if (match === 'firm' || firm) fields.push(key);
      else theirs = true;
    }
  }
  return {
    fields,
    items,
    untouched: !theirs && (fields.length > 0 || Object.keys(items).length > 0),
    written: theirs,
  };
}

function isBlank(list: BlockField, item: unknown): boolean {
  if (!list.itemFields) return fold(item) === '';
  const props = asProps(item);
  return !list.itemFields.some((field) => isSet(props[field.key]));
}

/**
 * The section's words without the starter's: what a page reads that leaves
 * them out. An item goes with its words, unless the creator put a picture or a
 * link in it: then only the words go.
 */
export function withoutStarterWords(
  definition: Definition,
  props: Props,
  course: { readonly courseTitle: string | null | undefined }
): Props {
  const { fields, items } = starterWordsIn(definition, props, course);
  const kept: Record<string, unknown> = { ...props };
  for (const key of fields) delete kept[key];
  for (const field of definition.fields) {
    const started = items[field.key];
    if (!started) continue;
    kept[field.key] = listOf(props, field.key).flatMap((item, at) => {
      if (!started.includes(at)) return [item];
      const own = asProps(item);
      if (!field.itemFields?.some((f) => isTheirs(f, own))) return [];
      const words = new Set(field.itemFields.filter(isWords).map((f) => f.key));
      return [
        Object.fromEntries(
          Object.entries(own).filter(([key]) => !words.has(key))
        ),
      ];
    });
  }
  return kept;
}
