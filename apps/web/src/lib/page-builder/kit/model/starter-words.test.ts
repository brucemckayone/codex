import { describe, expect, it } from 'vitest';
import known from './__fixtures__/starter-words.known.json';
import { DEFINITIONS } from './catalog';
import { SECTION_TYPE_IDS, type SectionTypeId } from './ids';
import { RECIPE_IDS, recipeSections } from './recipes';
import { starterWordsIn, withoutStarterWords } from './starter-words';

type Props = Record<string, unknown>;

const TITLE = 'Bone Deep';
const TITLES = [
  TITLE,
  'A',
  "What's $& (.*) [x]+ \\ ^ {title}?",
  'The “quiet” hour’s end',
  '呼吸 & breath 🌬️',
  `A long way ${'down and '.repeat(30)}out`,
];

const starter = (type: SectionTypeId, courseTitle = TITLE, courseLede = '') =>
  ({ ...DEFINITIONS[type].starter({ courseTitle, courseLede }) }) as Props;
const ask = (type: SectionTypeId, props: Props, courseTitle = TITLE) =>
  starterWordsIn(DEFINITIONS[type], props, { courseTitle });
const without = (type: SectionTypeId, props: Props, courseTitle = TITLE) =>
  withoutStarterWords(DEFINITIONS[type], props, { courseTitle });

/** Types whose starter has no words, and the hero, whose title is theirs. */
const SILENT: readonly SectionTypeId[] = [
  'break',
  'button',
  'heading',
  'picture',
];
const SPOKEN = SECTION_TYPE_IDS.filter(
  (type) => type !== 'hero' && !SILENT.includes(type)
);

describe('a section nobody has written in', () => {
  it.each(TITLES)('is the starter’s, in every type and recipe: %s', (title) => {
    for (const type of SPOKEN) {
      expect(ask(type, starter(type, title), title).untouched, type).toBe(true);
    }
    for (const id of RECIPE_IDS) {
      const context = { courseTitle: title, courseLede: null };
      for (const { type, props } of recipeSections(id, context)) {
        const { untouched } = ask(type as SectionTypeId, props, title);
        expect(untouched, `${id}: ${type}`).toBe(type !== 'hero');
      }
    }
  });

  it.each(TITLES)('is so once it has been read back too: %s', (title) => {
    for (const type of SPOKEN) {
      const read = DEFINITIONS[type].coerce(starter(type, title)) as Props;
      // "{title} at a glance", cut back to the title: that is theirs.
      const cut = title.startsWith(String(read.heading));
      expect(ask(type, read, title).untouched, type).toBe(!cut);
    }
  });

  it('leaves no words behind', () => {
    for (const type of SPOKEN) {
      const left = DEFINITIONS[type].coerce(without(type, starter(type)));
      const words = JSON.stringify(left).match(/[A-Z][a-z]+ [a-z]/g);
      expect(words, type).toBeNull();
    }
  });

  it('with no words in its starter: there is nothing to say', () => {
    for (const type of SILENT) {
      expect(ask(type, starter(type))).toEqual({
        fields: [],
        items: {},
        untouched: false,
        written: false,
      });
    }
  });
});

describe('the hero', () => {
  it.each(TITLES)('its title is the creator’s: %s', (title) => {
    expect(ask('hero', starter('hero', title), title)).toEqual({
      fields: ['body'],
      items: {},
      untouched: false,
      written: true,
    });
    const read = DEFINITIONS.hero.coerce(starter('hero', title)) as Props;
    expect(ask('hero', read, title).fields).not.toContain('heading');
  });

  it('its line is the creator’s, where the portal has one', () => {
    expect(
      ask('hero', starter('hero', TITLE, 'A slow way down.')).fields
    ).toEqual([]);
  });

  it('so is the story’s', () => {
    const props = starter('story', TITLE, 'A slow way down.');
    expect(ask('story', props)).toEqual({
      fields: [],
      items: { steps: [0, 1, 2] },
      untouched: false,
      written: true,
    });
  });
});

describe('a portal renamed since', () => {
  it.each([
    'benefits',
    'cta',
    'curriculum',
    'faq',
    'inside',
    'instructor',
    'preview',
    'pricing',
    'problem',
    'text',
    'transformation',
    'video',
  ] as const)('%s still holds the starter’s words, with the old title', (type) => {
    expect(ask(type, starter(type, 'Winter Light')).untouched).toBe(true);
  });

  it('a lone short heading with another title could be the creator’s, so it is', () => {
    for (const type of ['testimonials', 'gallery', 'stats'] as const) {
      expect(ask(type, starter(type, 'Winter Light')).fields, type).toEqual([]);
    }
  });

  it('with no title to go by, it does not guess more', () => {
    expect(ask('pricing', { heading: 'Start gently' }, '').fields).toEqual([]);
    expect(ask('problem', starter('problem'), '').untouched).toBe(true);
  });
});

describe('the creator’s own words', () => {
  it.each([
    ['pricing', { heading: 'Start gently' }],
    ['text', { heading: 'Why I made this', body: 'My mother taught me.' }],
    ['transformation', { heading: 'Where grief takes you', after: ['Rest'] }],
    ['cta', { heading: 'Ready to begin again?', body: 'Come as you are.' }],
    [
      'faq',
      {
        items: [{ question: 'Who is this for?', answer: 'For anyone tired.' }],
      },
    ],
    // One word of ours changed, in each.
    ['problem', { heading: 'You already know something must change' }],
    ['cta', { body: 'Join today and take the first step this spring.' }],
    // Written round the title, not another title.
    [
      'instructor',
      {
        body: 'I created Bone Deep, the winter my mother died, to share what has helped the people I work with most.',
      },
    ],
  ] as const)('%s: %j is left alone', (type, props) => {
    expect(ask(type, props)).toEqual({
      fields: [],
      items: {},
      untouched: false,
      written: true,
    });
    expect(without(type, props)).toEqual(props);
  });

  it('a starter’s item is told apart from the ones beside it, wherever it was moved', () => {
    const [first, second, third] = starter('problem').points as string[];
    const props = { points: [third, 'You wake at three.', '', first, second] };
    expect(ask('problem', props).items).toEqual({ points: [0, 3, 4] });
    expect(without('problem', props)).toEqual({
      points: ['You wake at three.', ''],
    });
  });

  it('a question of ours with their answer is theirs', () => {
    const items = starter('faq').items as {
      question: string;
      answer: string;
    }[];
    const props = {
      items: [{ ...items[1], answer: 'An hour a week.' }, items[2]],
    };
    expect(ask('faq', props).items).toEqual({ items: [1] });
  });

  it('a plain heading of ours stays above them, and goes when nothing is theirs', () => {
    const own = { question: 'Is it live?', answer: 'No.' };
    const heading = 'Questions, answered';
    expect(ask('faq', { heading, items: [own] }).fields).toEqual([]);
    expect(ask('faq', { heading }).fields).toEqual(['heading']);
    expect(
      ask('instructor', { ...starter('instructor'), name: 'Luzura' }).fields
    ).toEqual(['body']);
  });

  it('a problem’s heading is a claim, not a plain heading: it goes either way', () => {
    const props = { ...starter('problem'), body: 'Mine.', points: ['Mine.'] };
    expect(ask('problem', props)).toEqual({
      fields: ['heading'],
      items: {},
      untouched: false,
      written: true,
    });
  });

  it('a picture they put with our words is kept, without them', () => {
    const image = { key: 'k', width: 3, height: 2 };
    const steps = starter('story').steps as Props[];
    const props = { ...starter('story'), steps: [{ ...steps[0], image }] };
    expect(ask('story', props).untouched).toBe(false);
    expect(without('story', props).steps).toEqual([{ image }]);
  });
});

it('overlooks only spaces and the shape of quote marks', () => {
  const typed = {
    body: '  Every practice in Bone Deep, in the order  you’ll meet them. ',
    heading: 'What’s inside',
  };
  expect(ask('inside', typed).untouched).toBe(true);
  expect(ask('inside', { heading: 'WHAT’S INSIDE' }).fields).toEqual([]);
});

it('changes nothing it is given', () => {
  const props = Object.freeze({
    ...starter('problem'),
    points: Object.freeze([
      ...(starter('problem').points as string[]),
      'Mine.',
    ]),
  });
  expect(without('problem', props)).toEqual({ points: ['Mine.'] });
});

/**
 * Every starter there has ever been, `{title}` where the title goes. A page
 * keeps the words it was made with, so none of these may ever be forgotten.
 */
describe('a starter reworded', () => {
  const filled = JSON.parse(
    JSON.stringify(known).replaceAll('{title}', TITLE)
  ) as { type: SectionTypeId; words: Props }[];

  it.each(
    filled
  )('keeps its old words: put them in starter-words-earlier.ts ($type)', ({
    type,
    words,
  }) => {
    const { fields, items } = ask(type, words);
    for (const [key, value] of Object.entries(words)) {
      const all = Array.isArray(value) ? value.map((_, at) => at) : null;
      if (all) expect(items[key], `${type}.${key}`).toEqual(all);
      else expect(fields, `${type}.${key}: ${String(value)}`).toContain(key);
    }
  });

  it('is added to the list of all there have been (starter-words.known.json)', () => {
    for (const type of SECTION_TYPE_IDS) {
      const words = Object.fromEntries(
        Object.entries(starter(type, '{title}')).filter(
          ([key, value]) =>
            value !== '{title}' &&
            DEFINITIONS[type].fields.some(
              (field) =>
                field.key === key &&
                ['text', 'textarea', 'list', 'items'].includes(field.control)
            )
        )
      );
      if (Object.keys(words).length === 0) continue;
      expect(known, type).toContainEqual({ type, words });
    }
  });
});
