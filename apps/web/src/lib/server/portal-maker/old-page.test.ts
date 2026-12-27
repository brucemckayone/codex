/**
 * An old page as the maker's document. That the page looks the same when it is
 * drawn from it is asked in `$lib/portal-maker`, of the function that draws it.
 */
import type {
  OldPortalPage,
  PageSection,
  PortalDoc,
  StoredPortal,
} from '@codex/shared-types';
import { portalDocSchema } from '@codex/validation';
import { describe, expect, it } from 'vitest';
import { DEFINITIONS } from '$lib/page-builder/kit/model/catalog';
import type { BlockField } from '$lib/page-builder/kit/model/types';
import { copyOf, documentOfOldPage, openPortalOf } from './old-page';

const STAGE = '11111111-1111-4111-8111-111111111111';
const PIECE = '22222222-2222-4222-8222-222222222222';
const FILM = '33333333-3333-4333-8333-333333333333';
const CLIP = '44444444-4444-4444-8444-444444444444';
const REEL = '55555555-5555-4555-8555-555555555555';

const section = (
  type: string,
  props: Record<string, unknown> = {},
  enabled = true
): PageSection =>
  ({ id: `${type}-${Math.random()}`, type, enabled, props }) as PageSection;
const page = (
  sections: PageSection[],
  over: Partial<OldPortalPage> = {}
): OldPortalPage => ({
  wasPublic: true,
  title: 'Bone deep',
  sections,
  design: { style: 'bold' } as OldPortalPage['design'],
  seo: null,
  kicker: null,
  lede: null,
  guide: { name: '', bio: null, quote: null, picture: null },
  voices: [],
  cover: null,
  firstPicture: null,
  intro: null,
  clip: null,
  reel: null,
  stages: [
    {
      id: STAGE,
      name: 'Going under',
      gloss: '',
      about: '',
      picture: null,
      practices: [{ content: PIECE, tryIt: false }],
    },
  ],
  price: { once: 4900, monthly: null, yearly: null, memberships: [] },
  ...over,
});
const today = (old: OldPortalPage) => documentOfOldPage(old, false).doc;
const drawn = (old: OldPortalPage) => documentOfOldPage(old, true).doc;

describe('the words of an old page', () => {
  const written = page(
    [
      section('hero', { eyebrow: 'For the tired', body: 'Ten nights.' }),
      section('problem', {
        eyebrow: 'My own label',
        heading: 'You wake at four',
        body: 'And nobody knows.',
        points: ['You count.', 'You give up.'],
      }),
      section('transformation', {
        heading: 'What turns',
        beforeLabel: 'Before',
        afterLabel: 'Afterwards',
        before: ['You lie awake.'],
        after: ['You sleep.'],
      }),
      section('benefits', { items: [{ title: 'Rest', detail: 'By night 3' }] }),
      section('preview', { caption: 'From night one' }),
      section('instructor', {
        name: 'Somebody',
        role: 'Guide',
        quote: 'Come as you are.',
        body: 'I began by the sea.',
        credentials: ['Ten years'],
      }),
      section('testimonials', {
        items: [{ quote: 'It held.', name: 'Ana', detail: 'nurse' }],
      }),
      section('faq', { items: [{ question: 'When?', answer: 'At night.' }] }),
      section('pricing', { heading: 'Begin tonight', body: 'Any time.' }),
      section('text', { heading: 'A word first', body: 'Nobody reads this.' }),
    ],
    {
      reel: REEL,
      seo: { title: 'Bone', description: 'For search' },
      design: {
        style: 'bold',
        world: 'water',
        lettered: true,
        page: 'touch',
      } as unknown as OldPortalPage['design'],
    }
  );

  it('have each their box', () => {
    expect(today(written)).toEqual({
      title: 'Bone deep',
      line: 'Ten nights.',
      forYou: 'You wake at four\nAnd nobody knows.',
      after: ['You sleep.'],
      needs: '',
      guide: {
        name: 'Somebody',
        role: 'Guide',
        words: 'Come as you are.',
        picture: null,
      },
      voices: [{ text: 'It held.', by: 'Ana, nurse' }],
      faq: [{ question: 'When?', answer: 'At night.' }],
      off: [],
      page: 'touch',
      choices: {
        today: {
          over: 'For the tired',
          signs: ['You count.', 'You give up.'],
          before: ['You lie awake.'],
          nowTitle: 'Before',
          afterTitle: 'Afterwards',
          feels: [{ title: 'Rest', line: 'By night 3' }],
          reel: REEL,
          story: 'I began by the sea.',
          credentials: ['Ten years'],
          priceTitle: 'Begin tonight',
          priceText: 'Any time.',
          world: 'water',
          lettered: true,
        },
        through: { world: 'water' },
      },
      cover: null,
      firstPicture: null,
      film: null,
      searchWords: { title: 'Bone', line: 'For search' },
      stages: written.stages,
      price: written.price,
      payWords: { ways: {}, best: null, note: '' },
      ours: [],
      // In the page's order, the creator's own titles marked as such.
      oldWords: [
        { part: 'problem', title: true, text: 'My own label' },
        { part: 'transformation', title: true, text: 'What turns' },
        { part: 'preview', title: false, text: 'From night one' },
        { part: 'text', title: true, text: 'A word first' },
        { part: 'text', title: false, text: 'Nobody reads this.' },
      ],
    });
  });

  it('are listed by part, as visitors meet them, on today’s page alone', () => {
    const order = page([
      section('faq', { items: [{ question: 'When?', answer: 'Now.' }] }),
      section('hero'),
      section('text', { body: 'Nobody sees it.' }),
      section('problem', { heading: 'Hidden' }, false),
      section('instructor', { name: 'Somebody' }),
      section('pricing'),
    ]);
    expect(documentOfOldPage(order, false).parts).toEqual([
      'hero',
      'faq',
      'curriculum',
      'instructor',
      'pricing',
    ]);
    expect(documentOfOldPage(order, true).parts).toBeNull();
  });

  it('come from the course where the page says nothing', () => {
    const doc = today(
      page([section('hero')], {
        lede: 'Ten nights by the river.',
        kicker: 'A portal for the tired',
      })
    );
    expect(doc.line).toBe('Ten nights by the river.');
    expect(doc.choices.today?.over).toBe('A portal for the tired');
  });
});

describe('a part the creator had hidden', () => {
  it('is left off, its words kept', () => {
    const doc = today(
      page([
        section('problem', { heading: 'You wake at four' }, false),
        section('transformation', { after: ['You sleep.'] }, false),
        section('benefits', { items: [{ title: 'Rest' }] }, false),
        section('instructor', { name: 'Somebody' }, false),
        section('testimonials', { items: [{ quote: 'It held.' }] }, false),
        section('faq', { items: [{ question: 'When?', answer: 'x' }] }, false),
      ])
    );
    expect(doc.off).toEqual(['why', 'guide', 'voices', 'faq']);
    expect(doc.choices.today).toMatchObject({ turn: false, feel: false });
    expect(doc).toMatchObject({
      forYou: 'You wake at four',
      after: ['You sleep.'],
      guide: { name: 'Somebody' },
      voices: [{ text: 'It held.' }],
      faq: [{ question: 'When?' }],
      oldWords: [],
    });
  });

  it('stays hidden when it holds nothing but its list', () => {
    const doc = today(
      page([section('problem', { points: ['You count.'] }, false)])
    );
    expect(doc).toMatchObject({ forYou: '', off: ['why'] });
    expect(doc.choices.today?.signs).toEqual(['You count.']);
  });

  it('is so as well where only the course has the words', () => {
    const doc = today(
      page([section('hero')], {
        guide: {
          name: 'Somebody',
          bio: 'Long ago',
          quote: 'Come',
          picture: null,
        },
        voices: [{ quote: 'It held.', name: 'Ana', context: null }],
        reel: REEL,
      })
    );
    expect(doc.off).toEqual(['guide', 'voices']);
    expect(doc.guide).toMatchObject({ name: 'Somebody', words: 'Come' });
    expect(doc.choices.today).toEqual({
      reel: REEL,
      reelOn: false,
      story: 'Long ago',
    });
  });

  it('gives way to the course’s guide in nothing that is shown', () => {
    const doc = today(
      page([section('instructor', { name: 'Somebody' })], {
        guide: { name: 'Other', bio: 'Long ago', quote: 'Come', picture: null },
      })
    );
    expect(doc.guide).toMatchObject({ name: 'Somebody', words: '' });
    expect(doc.off).toEqual([]);
  });
});

describe('words with no box of their own', () => {
  const both = [
    ['today’s page', today],
    ['a drawn one', drawn],
  ] as const;

  it.each(
    both
  )('are what is included, and a note nobody sees, from %s', (_, read) => {
    const doc = read(
      page([
        section('pricing', {
          note: 'Begin whenever you like',
          ctaLabel: 'Join',
          included: [
            { fact: 'stages' },
            { fact: 'length', text: 'Ten slow nights' },
            { text: 'Printable workbook' },
          ],
        }),
      ])
    );
    expect(doc.oldWords).toEqual(
      [
        ['button', 'Join'],
        ['button', 'Begin whenever you like'],
        ['pricing', 'Ten slow nights'],
        ['pricing', 'Printable workbook'],
      ].map(([part, text]) => ({ part, title: false, text }))
    );
    expect(doc.payWords.note).toBe('');
  });

  it.each(
    both
  )('are those on buttons and beside them, each once, from %s', (_, read) => {
    const doc = read(
      page([
        section('hero', {
          body: 'Ten nights.',
          ctaLabel: 'Come in',
          note: 'No hurry.',
          secondaryLabel: 'Look inside',
          secondaryHref: '#curriculum',
          watchLabel: 'See a night',
        }),
        section('text', { body: 'Come in', ctaLabel: 'Come in' }),
        section('faq', {
          contactLabel: 'Write to me',
          contactHref: 'mailto:hello@example.com',
          note: 'No hurry.',
        }),
        section('button', { ctaLabel: 'To the river' }, false),
      ])
    );
    expect(doc.oldWords.map(({ part, text }) => [part, text])).toEqual([
      ['button', 'Come in'],
      ['button', 'No hurry.'],
      ['button', 'Look inside'],
      ['button', 'See a night'],
      // Said in the page's own text as well, which is another thing.
      ['text', 'Come in'],
      ['button', 'Write to me'],
      ['button', 'To the river'],
    ]);
  });

  it.each(
    both
  )('are none that an older page began with, from %s', (_, read) => {
    const began = [
      section('hero', { button: 'Get started' }),
      section('invite', { button: 'Begin', risk: 'Cancel anytime' }),
    ];
    expect(read(page(began)).oldWords).toEqual([]);
  });

  it.each(both)('are those of an unfinished item, from %s', (_, read) => {
    const doc = read(
      page([
        section('faq', {
          items: [
            { question: 'When?', answer: 'At night.' },
            { question: 'Where?', answer: ' ' },
            { answer: 'As long as you like.' },
            { question: '', answer: '' },
          ],
        }),
        section('testimonials', { items: [{ quote: '', name: 'Ana' }] }),
        section('benefits', {
          items: [
            { detail: 'By night 3' },
            { title: 'slept', figure: '98%' },
            // Not a number, so no page shows it.
            { title: 'of rest', figure: 'plenty' },
          ],
        }),
        section('stats', { items: [{ value: '40' }] }),
      ])
    );
    expect(doc.faq).toEqual([{ question: 'When?', answer: 'At night.' }]);
    expect(doc.voices).toEqual([]);
    expect(doc.oldWords.map(({ part, text }) => [part, text])).toEqual([
      ['faq', 'Where?'],
      ['faq', 'As long as you like.'],
      ['testimonials', 'Ana'],
      ['benefits', 'By night 3'],
      // The words are in their box, and the number says nothing alone.
      ['benefits', '98% slept'],
      ['benefits', 'plenty of rest'],
      ['stats', '40'],
    ]);
  });

  it.each(both)('are the course’s, where %s says others', (_, read) => {
    const course = {
      lede: 'The course says this.',
      kicker: 'Its label',
      guide: { name: 'A', bio: 'Long ago', quote: 'Come', picture: null },
    };
    const own = [
      section('hero', { eyebrow: 'For the tired', body: 'Ten nights.' }),
      section('problem', { heading: 'You wake' }),
      section('instructor', { name: 'A', quote: 'Stay', body: 'By the sea' }),
    ];
    const doc = read(page(own, course));
    expect(doc.oldWords.map(({ part, text }) => [part, text])).toEqual([
      ['hero', 'Its label'],
      ['hero', 'The course says this.'],
      ['instructor', 'Come'],
      ['instructor', 'Long ago'],
    ]);
    // Where the page has none they are in the boxes, and only there.
    expect(read(page([], course)).oldWords).toEqual([]);
  });
});

describe('the words for the ways to pay', () => {
  const TIER = '66666666-6666-4666-8666-666666666666';
  const priced = {
    price: { once: 4900, monthly: 900, yearly: 9000, memberships: [TIER] },
  };
  const old = (doc: PortalDoc) => doc.oldWords.map(({ text }) => text);
  const own = {
    id: 'purchase',
    name: 'Walk it with me',
    blurb: 'All of it',
    bullets: ['A letter', ' ', 'A map'],
  };

  it.each([
    ['today’s page', today, 'pricing'],
    ['a drawn one', drawn, 'pricing'],
    ['an older page', today, 'invite'],
  ] as const)('come across from %s, and are no old words then', (_, read, type) => {
    const doc = read(
      page([section(type, { offers: [own, { id: `tier:${TIER}` }] })], priced)
    );
    expect(doc.payWords).toEqual({
      ways: {
        purchase: {
          name: 'Walk it with me',
          line: 'All of it',
          points: ['A letter', 'A map'],
        },
      },
      best: null,
      note: '',
    });
    expect(doc.oldWords).toEqual([]);
  });

  it('are the first of two for one way, and none for a way there can’t be', () => {
    const offers = [
      { id: 'purchase', name: 'The first' },
      { id: 'purchase', name: 'The second', bullets: ['And its point'] },
      { id: 'gift', name: 'No such way' },
      { name: 'Of no way at all' },
    ];
    const doc = today(page([section('pricing', { offers })], priced));
    expect(Object.values(doc.payWords.ways)).toMatchObject([
      { name: 'The first' },
    ]);
    expect(old(doc)).toEqual([
      'The second\nAnd its point',
      'No such way',
      'Of no way at all',
    ]);
  });

  it('mark as best what the checkout marks: the first it lists', () => {
    const best = (ids: string[], price = priced.price) =>
      today(
        page(
          [
            section('pricing', {
              offers: ids.map((id) => ({ id, best: true })),
            }),
          ],
          { price }
        )
      ).payWords.best;
    expect(best([`tier:${TIER}`, 'subscription-annual'])).toBe(
      'subscription-annual'
    );
    // One that isn't sold is marked for nobody, and only kept.
    const once = { ...priced.price, monthly: null, yearly: null };
    expect(best(['subscription-annual', `tier:${TIER}`], once)).toBe(
      `tier:${TIER}`
    );
    expect(best(['subscription-annual'], once)).toBe('subscription-annual');
    expect(best([])).toBeNull();
  });

  it('leave a button its words where the note begins with them', () => {
    const invite = { button: 'Start', priceNote: 'Start whenever you like' };
    const doc = today(page([section('invite', invite)], priced));
    expect(doc.payWords.note).toBe('Start whenever you like');
    expect(old(doc)).toEqual(['Start']);
  });

  it('have an older page’s note, and what it said above a price', () => {
    // With what stood above it, and its full stop, one letter too many.
    const long = 'x'.repeat(140 - 'For long. '.length + 1);
    const doc = today(
      page(
        [
          section('invite', {
            priceNote: 'Leave whenever you like',
            offers: [
              { ...own, who: 'For the tired' },
              { id: 'subscription-monthly', who: 'Unsure?' },
              { id: 'subscription-annual', who: 'For long', blurb: long },
            ],
          }),
        ],
        priced
      )
    );
    expect(doc.payWords).toMatchObject({
      note: 'Leave whenever you like',
      ways: {
        purchase: { line: 'For the tired. All of it' },
        'subscription-monthly': { line: 'Unsure?' },
        'subscription-annual': { line: long },
      },
    });
    expect(old(doc)).toEqual(['For long']);
    // By its older name the checkout never says it.
    const risk = today(
      page([section('invite', { risk: 'Leave whenever' })], priced)
    );
    expect(risk.payWords.note).toBe('');
    expect(old(risk)).toEqual(['Leave whenever']);
    // A long one is whole, and only once. Where both stand, the other is kept.
    const priceNote = 'Leave whenever you like. '.repeat(8).trim();
    const both = today(
      page([section('invite', { priceNote, risk: 'No risk' })], priced)
    );
    expect(both.payWords.note).toBe(priceNote);
    expect(old(both)).toEqual(['No risk']);
  });

  it('are kept whole where there are more points than a document holds', () => {
    const bullets = Array.from({ length: 61 }, (_, at) => `Point ${at + 1}`);
    const doc = today(
      page([section('pricing', { offers: [{ ...own, bullets }] })], priced)
    );
    expect(doc.payWords.ways.purchase?.points).toHaveLength(60);
    expect(old(doc)).toEqual(['Point 61']);
    expect(portalDocSchema.safeParse(doc).error).toBeUndefined();
  });

  it('stay hidden where their part was', () => {
    const offers = [
      { ...own, who: 'For the tired', best: true },
      { name: 'Of no way at all' },
    ];
    const doc = today(
      page(
        [section('invite', { offers, priceNote: 'Leave whenever' }, false)],
        priced
      )
    );
    expect(doc.payWords).toEqual({ ways: {}, best: null, note: '' });
    expect(old(doc).join('\n').split('\n').sort()).toEqual(
      [
        'A letter',
        'A map',
        'All of it',
        'For the tired',
        'Leave whenever',
        'Of no way at all',
        'Walk it with me',
      ].sort()
    );
  });
});

describe('a drawn page', () => {
  const short = 'For the tired';
  const long = 'Ten nights by the river, and what they leave.';

  it('makes the line and who it is for of a short and a long text', () => {
    const hero = section('hero', { eyebrow: short, body: long });
    expect(drawn(page([hero]))).toMatchObject({ line: short, forYou: long });
    expect(today(page([hero]))).toMatchObject({ line: long, forYou: '' });
    // Who it is for has words of its own: then the long one is the line.
    const asks = page([hero, section('problem', { heading: 'You wake' })]);
    expect(drawn(asks)).toMatchObject({ line: long, forYou: 'You wake' });
  });

  it('keeps as old words what it can’t leave off by itself', () => {
    const half = page([
      section('problem', { heading: 'You wake' }, false),
      section('transformation', { after: ['You sleep.'] }),
    ]);
    expect(drawn(half)).toMatchObject({
      forYou: '',
      after: ['You sleep.'],
      off: [],
      oldWords: [{ part: 'problem', text: 'You wake' }],
    });
    // Today's page has a switch for each.
    expect(today(half)).toMatchObject({ forYou: 'You wake', off: ['why'] });
    const neither = page([
      section('problem', { heading: 'You wake' }, false),
      section('transformation', { after: ['You sleep.'] }, false),
    ]);
    expect(drawn(neither)).toMatchObject({
      forYou: 'You wake',
      after: ['You sleep.'],
      off: ['why'],
      oldWords: [],
    });
  });

  it('never brings back signs its creator had hidden', () => {
    const signs = section('problem', { points: ['You count.'] }, false);
    const change = section('transformation', { after: ['You sleep.'] });
    for (const sections of [[signs, change], [signs]]) {
      const old = page(sections);
      expect(drawn(old).choices.today?.signs).toBeUndefined();
      expect(drawn(old)).toMatchObject({
        off: [],
        oldWords: [{ part: 'problem', text: 'You count.' }],
      });
      // Today's page has a switch for them.
      expect(today(old)).toMatchObject({
        off: ['why'],
        choices: { today: { signs: ['You count.'] } },
        oldWords: [],
      });
    }
  });

  it('says the beginning of the guide’s story where they have no line', () => {
    const story = `${'It began by the sea. '.repeat(20)}`.trim();
    const guide = page([section('instructor', { name: 'A', body: story })]);
    expect(drawn(guide).guide.words.length).toBeLessThan(story.length);
    expect(story.startsWith(drawn(guide).guide.words)).toBe(true);
    expect(drawn(guide).choices.today?.story).toBe(story);
    expect(today(guide).guide.words).toBe('');
  });
});

describe('our own starter sentences', () => {
  const starter = (type: 'problem' | 'faq') =>
    DEFINITIONS[type].starter({
      courseTitle: 'Bone deep',
      courseLede: null,
    }) as Record<string, unknown>;

  it('stay where they stand, and are known as ours', () => {
    const doc = today(page([section('problem', starter('problem'))]));
    const [large, small] = doc.forYou.split('\n');
    expect(large).toBe(starter('problem').heading);
    expect(doc.ours).toEqual(
      expect.arrayContaining([
        large,
        small,
        ...(starter('problem').points as string[]),
      ])
    );
    expect(doc.oldWords).toEqual([]);
  });

  it('are named only while a box says one, and never as old words', () => {
    const doc = today(
      page([
        section('faq', {
          ...starter('faq'),
          items: [
            { question: 'Mine?', answer: 'Mine.' },
            ...(starter('faq').items as object[]).slice(1),
          ],
        }),
        section(
          'text',
          DEFINITIONS.text.starter({
            courseTitle: 'Bone deep',
            courseLede: null,
          }) as Record<string, unknown>
        ),
      ])
    );
    expect(doc.ours).not.toContain('Mine.');
    expect(doc.ours).toHaveLength(4);
    // "Questions, answered" is a title nobody chose, unless they wrote below it.
    expect(doc.oldWords.filter(({ part }) => part === 'text')).toEqual([]);
  });
});

describe('its pictures and films', () => {
  const cover = { key: 'c', w: 3, h: 2, drawn: null };
  const first = { key: 'f', w: 3, h: 2 };

  it('keep both pictures until their creator chooses', () => {
    const both = page([], { cover, firstPicture: first });
    for (const doc of [today(both), drawn(both)])
      expect(doc).toMatchObject({ cover, firstPicture: first });
  });

  it('make a cover of the only one, where visitors see it', () => {
    const one = page([], { firstPicture: first });
    expect(today(one)).toMatchObject({
      cover: { ...first, drawn: null },
      firstPicture: null,
    });
    // A drawn page shows none today, so it shows none until it is chosen.
    expect(drawn(one)).toMatchObject({ cover: null, firstPicture: first });
  });

  it('keep the film of a practice that a drawn page doesn’t show', () => {
    const { choices } = drawn(page([], { reel: CLIP }));
    expect(choices.today).toEqual({ reel: CLIP, reelOn: false });
  });

  it('open with the film, else the clip, unless the page was told not to', () => {
    const film = (over: Partial<OldPortalPage>, media?: string) =>
      today(page([section('hero', media ? { media } : {})], over)).film;
    expect(film({ intro: FILM, clip: CLIP })).toBe(FILM);
    expect(film({ clip: CLIP })).toBe(CLIP);
    expect(film({ clip: CLIP }, 'image')).toBeNull();
    expect(film({ intro: FILM }, 'none')).toBe(FILM);
  });
});

// ── Nothing is lost, and all of it can be saved ─────────────────────────────

let word = 0;
/** Every text a section can hold, each a word of its own, as long as may be. */
function filled(type: string, fields: readonly BlockField[], long: boolean) {
  const words: string[] = [];
  const say = (max = 60) => {
    word += 1;
    const own = `w${word}x`;
    words.push(own);
    return long ? own.padEnd(max, ' lorem ipsum').slice(0, max).trim() : own;
  };
  const props: Record<string, unknown> = {};
  for (const field of fields) {
    const many = field.maxItems ?? 6;
    if (field.control === 'text' || field.control === 'textarea')
      props[field.key] = say(field.maxLength);
    else if (field.control === 'list')
      props[field.key] = Array.from({ length: many }, () => say());
    else if (field.control === 'items')
      props[field.key] = Array.from({ length: many }, () =>
        Object.fromEntries(
          (field.itemFields ?? []).flatMap((item): [string, unknown][] => {
            // An item can want a picture, or a number, to be one at all.
            if (item.control === 'image') return [[item.key, { key: 'k' }]];
            if (item.control === 'offer') return [[item.key, 'purchase']];
            if (item.control === 'list') return [[item.key, [say(), say()]]];
            if (item.key === 'figure' || item.key === 'value')
              return [[item.key, '12']];
            return item.control === 'text' || item.control === 'textarea'
              ? [[item.key, say(item.maxLength)]]
              : [];
          })
        )
      );
  }
  // "What's included": the studio has a control of its own for it.
  if (type === 'pricing')
    props.included = [{ text: say(80) }, { fact: 'stages', text: say(80) }];
  return { props, words };
}

describe.each([
  ['shown', true, false],
  ['hidden', false, false],
  ['shown, and as long as they may be', true, true],
] as const)('every section there is, %s', (_, shown, long) => {
  const everything = () => {
    const all = Object.values(DEFINITIONS).flatMap(({ type, fields }) =>
      // And a second of each kind, which no page has ever shown.
      [filled(type, fields, long), filled(type, fields, long)].map((made) => ({
        ...made,
        section: section(type, made.props, shown),
      }))
    );
    return {
      old: page(
        all.map((made) => made.section),
        {
          title: 'T'.repeat(long ? 500 : 9),
          seo: {
            title: 'S'.repeat(long ? 160 : 9),
            description: 'D'.repeat(long ? 320 : 9),
          },
        }
      ),
      words: all.flatMap((made) => made.words),
    };
  };

  it.each([
    ['today’s page', today],
    ['a drawn one', drawn],
  ])('has a place for each of its words from %s', (_page, read) => {
    const { old, words } = everything();
    const doc = JSON.stringify(read(old));
    expect(words.length).toBeGreaterThan(200);
    expect(words.filter((own) => !doc.includes(own))).toEqual([]);
  });

  it('can be saved as it is', () => {
    for (const read of [today, drawn]) {
      const { old } = everything();
      expect(portalDocSchema.safeParse(read(old)).error).toBeUndefined();
    }
  });
});

it('a page of any shape at all gives a document that can be saved', () => {
  for (const sections of [
    null,
    'x',
    [null, 3, { type: 'hero' }],
    [{ id: 'a', type: 'nothing', props: 4 }],
    [{ id: 'a', type: 'faq', props: { items: 'x' } }],
  ])
    for (const read of [today, drawn])
      expect(
        portalDocSchema.safeParse(
          read(page(sections as unknown as PageSection[], { design: null }))
        ).success
      ).toBe(true);
});

describe('a portal opened', () => {
  const stored = (over: Partial<StoredPortal> = {}) =>
    ({
      id: STAGE,
      rev: 0,
      draft: null,
      live: null,
      from: 'oldPage',
      oldPage: page([section('hero', { body: 'As it is.' })]),
      ...over,
    }) as StoredPortal;
  const draft = { ...today(page([])), line: 'As I write it.' };

  it('has what is live from its old page, and the draft when there is one', () => {
    const open = openPortalOf(stored(), false);
    expect(open).toMatchObject({ draft: null, live: { line: 'As it is.' } });
    expect(open).not.toHaveProperty('oldPage');
    expect(openPortalOf(stored({ rev: 4, draft }), false)).toMatchObject({
      draft: { line: 'As I write it.' },
      live: { line: 'As it is.' },
      oldParts: ['hero', 'curriculum', 'pricing'],
    });
  });

  it('has nothing live when nobody could ever see it', () => {
    const oldPage = { ...page([]), wasPublic: false };
    expect(openPortalOf(stored({ oldPage }), false)).toMatchObject({
      live: null,
      draft: { title: 'Bone deep' },
    });
    expect(openPortalOf(stored({ oldPage, draft }), false).draft).toBe(draft);
    expect(openPortalOf(stored({ oldPage: null, draft }), false)).toMatchObject(
      {
        live: null,
        oldParts: null,
      }
    );
  });

  it('says what its cards say until its first publish, where that changes', () => {
    const lede = 'Grief is not a problem. These practices make room for it.';
    const hero = section('hero', { eyebrow: 'For the weight', body: '' });
    const open = (over: Partial<OldPortalPage>, draws = true) =>
      openPortalOf(stored({ oldPage: page([hero], over) }), draws);
    // The line is the short one now, and the course's own words say who it is for.
    const split = open({ lede });
    expect(split.oldLine).toBe(lede);
    expect(split.live).toMatchObject({
      line: 'For the weight',
      forYou: lede,
      // The search result had them, for the page had none of its own.
      searchWords: { line: lede },
    });
    // On today's page they are the line still.
    expect(open({ lede }, false)).toMatchObject({
      oldLine: null,
      live: { line: lede, searchWords: { line: '' } },
    });
    // Words for the search are the creator's own, and stay.
    const seo = { title: '', description: 'Room for grief.' };
    expect(open({ lede, seo }).live?.searchWords.line).toBe('Room for grief.');
    // Nobody has seen it: nothing changes for anybody.
    const never = open({ lede, wasPublic: false });
    expect(never.oldLine).toBeNull();
    expect(never.draft?.searchWords.line).toBe('');
    expect(openPortalOf(stored({ oldPage: null, draft }), true).oldLine).toBe(
      null
    );
  });

  it('has for the search no more than can be saved, in whole sentences or words', () => {
    const line = (lede: string) =>
      today(page([section('hero', { body: 'Its own.' })], { lede })).searchWords
        .line;
    const sentence = 'These are the words of one sentence, all of it. ';
    expect(line(sentence.repeat(9))).toBe(sentence.repeat(6).trim());
    const long = line('word '.repeat(90));
    expect(long).toHaveLength(319);
    expect(long.endsWith('word')).toBe(true);
    expect(line('x'.repeat(400))).toHaveLength(320);
  });

  it('is copied as it is being written, with no price and new stages', () => {
    const doc: PortalDoc = {
      ...today(page([])),
      firstPicture: { key: 'f', w: 3, h: 2 },
      oldWords: [{ part: 'text', title: false, text: 'Old' }],
    };
    const copy = copyOf(openPortalOf(stored({ draft: doc }), false));
    expect(copy).toMatchObject({
      title: 'Bone deep (copy)',
      price: { once: null, memberships: [] },
      firstPicture: null,
      oldWords: [],
      stages: [{ name: 'Going under', practices: doc.stages[0]?.practices }],
    });
    expect(copy?.stages[0]?.id).not.toBe(STAGE);
    expect(portalDocSchema.safeParse(copy).success).toBe(true);
  });
});
