/**
 * What a portal holds today, as the one document every drawn sales page says.
 * The pages are real shapes: one stored before the page kit, MARROW's own
 * four, and ones a creator has only half filled in.
 */
import type { CourseOffer, JourneyStageView } from '@codex/shared-types';
import { describe, expect, it } from 'vitest';
import { SECTION_TYPE_IDS, starterSection } from '$lib/page-builder/kit';
import { upgradePage } from '$lib/page-builder/kit/model/upgrade';
import {
  deriveOfferPaths,
  deriveOfferPathsForPage,
} from '$lib/page-builder/offer-paths';
import { PORTALS } from './__fixtures__/portals';
import type { SalesInput } from './chapters';
import {
  portalDocumentOf,
  said,
  stagesOf,
  waysOf as waysSaid,
} from './document';

const CDN = 'https://cdn.test/m';

const offer = (over: Partial<CourseOffer> = {}): CourseOffer => ({
  courseId: 'c',
  organizationId: 'o',
  paths: [],
  purchase: null,
  subscription: null,
  tiers: [],
  entitled: false,
  ...over,
});
const SOUL_PATH = {
  tierId: 't1',
  tierName: 'Soul Path',
  priceMonthly: 1500,
  priceAnnual: 14400,
};
const PLAN = { planId: 'p', priceMonthly: 700, priceAnnual: 7000 };

type Practice = JourneyStageView['practices'][number];
const practice = (title: string, over: Partial<Practice> = {}): Practice => ({
  contentId: title,
  slug: null,
  title,
  contentType: 'audio',
  sortOrder: 0,
  durationSeconds: 600,
  ...over,
});
const stage = (
  name: string,
  practices: Practice[],
  over: Partial<JourneyStageView> = {}
): JourneyStageView => ({
  id: name,
  name,
  gloss: null,
  sortOrder: 0,
  practices,
  ...over,
});

const COURSE: SalesInput['course'] = {
  title: 'Bone Deep',
  lede: 'Where the body keeps what the mind has agreed to forget.',
  kicker: 'The practice of not leaving',
  heroImageUrl: null,
  coverImageUrl: `${CDN}/1600x900-0a1b2c3d/md.webp`,
  filmsAttached: { intro: false, reel: false, hero: false },
};
type Raw = { type: string; props?: Record<string, unknown>; enabled?: boolean };
/** A page exactly as it is stored, through the same door the load takes. */
function page(
  sections: Raw[],
  over: Partial<SalesInput> = {},
  design: Record<string, unknown> | undefined = { style: 'bold' }
): SalesInput {
  return {
    sections: upgradePage({
      design,
      sections: sections.map((s, i) => ({
        id: `s${i}`,
        enabled: true,
        props: {},
        ...s,
      })),
    }).sections,
    course: COURSE,
    stages: [
      stage('Arriving', [practice('Vibration'), practice('Tuning fork')]),
      stage('Staying', [practice('Ocean breath')], { sortOrder: 1 }),
    ],
    testimonials: [],
    offer: offer({ paths: ['purchase'], purchase: { priceCents: 87600 } }),
    orgName: 'MARROW',
    ...over,
  };
}
const read = (...args: Parameters<typeof page>) =>
  portalDocumentOf(page(...args));

describe('the opening', () => {
  it('a portal with a short line and a longer one uses both, once each', () => {
    const doc = read([
      {
        type: 'hero',
        props: { eyebrow: 'A four-practice descent', body: 'Slow work.' },
      },
    ]);
    expect(doc.line).toBe('A four-practice descent');
    expect(doc.forYou).toEqual({ say: 'Slow work.', more: null });
  });

  it('says where someone is from the problem, and then the opening text is the line', () => {
    const doc = read([
      { type: 'hero', props: { eyebrow: 'Lineage', body: 'An inheritance.' } },
      {
        type: 'problem',
        props: { heading: 'Some of it was never yours', body: 'A temper.' },
      },
    ]);
    expect(doc.line).toBe('An inheritance.');
    expect(doc.forYou).toEqual({
      say: 'Some of it was never yours',
      more: 'A temper.',
    });
  });

  it('with no sections at all it reads the course, whose lede may be rich text', () => {
    const rich = JSON.stringify({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Plain words.' }],
        },
      ],
    });
    const doc = read([], { course: { ...COURSE, lede: rich } });
    expect(doc.line).toBe('The practice of not leaving');
    expect(doc.forYou?.say).toBe('Plain words.');
  });

  it('one line is the line, and nobody is told who it is for', () => {
    for (const course of [
      { ...COURSE, kicker: null },
      { ...COURSE, lede: null },
      { ...COURSE, lede: '   ' },
    ]) {
      const doc = read([], { course });
      expect(doc.line).toBeTruthy();
      expect(doc.forYou).toBeNull();
    }
    const none = read([], { course: { ...COURSE, kicker: null, lede: null } });
    expect(none.line).toBeNull();
    expect(none.forYou).toBeNull();
  });
});

describe('a text too long to say large', () => {
  it('ends at a sentence, and keeps every word', () => {
    const long = `${'One two three. '.repeat(10)}The end.`;
    const { say, more } = said(long, 60);
    expect(say.length).toBeLessThanOrEqual(60);
    expect(say.endsWith('.')).toBe(true);
    expect(`${say} ${more}`).toBe(long);
  });

  it('never cuts inside a sentence, however long the first is', () => {
    const one = `${'word '.repeat(80)}end`;
    expect(said(one, 60)).toEqual({ say: one, more: null });
    expect(said(`${one}. Then this.`, 60)).toEqual({
      say: `${one}.`,
      more: 'Then this.',
    });
  });

  it('is left alone when it fits', () => {
    expect(said('  Short.  ', 60)).toEqual({ say: 'Short.', more: null });
  });
});

describe('the stages', () => {
  it('keep the creator’s order, not the order they arrive in', () => {
    const [a, b] = stagesOf([
      stage('Second', [], { sortOrder: 2 }),
      stage('First', [practice('b', { sortOrder: 5 }), practice('a')], {
        sortOrder: 1,
      }),
    ]);
    expect([a?.name, b?.name]).toEqual(['First', 'Second']);
    expect(a?.practices.map((p) => p.title)).toEqual(['a', 'b']);
  });

  it('say how long they are only when all of it is known', () => {
    const doc = read([], {
      stages: [
        stage('Known', [practice('a'), practice('b')]),
        stage('Part known', [
          practice('c'),
          practice('d', { contentType: 'written', durationSeconds: null }),
        ]),
        stage('Empty', []),
      ],
    });
    expect(doc.stages.map((s) => s.min)).toEqual([20, null, null]);
    expect(doc.totals).toEqual({ stages: 3, practices: 4, min: null });
    expect(doc.stages[1]?.practices.map((p) => [p.kind, p.min])).toEqual([
      ['Recording', 10],
      ['Reading', null],
    ]);
  });

  it('a stage without a name is known by its number', () => {
    const [one] = stagesOf([stage('  ', [])]);
    expect(one).toMatchObject({ name: 'Stage I', named: false });
  });

  it('show the picture chosen for them, else a frame of their film, else their first practice that has one', () => {
    const thumb = `${CDN}/p/md.webp`;
    const [chosen, own, first, none] = stagesOf([
      stage('z', [practice('p', { thumbnailUrl: thumb })], {
        pictureUrl: `${CDN}/chosen/lg.webp`,
        imageUrl: `${CDN}/own/md.webp`,
        sortOrder: -1,
      }),
      stage('a', [practice('p', { thumbnailUrl: thumb })], {
        imageUrl: `${CDN}/own/md.webp`,
      }),
      stage(
        'b',
        [practice('p'), practice('q', { thumbnailUrl: thumb, sortOrder: 1 })],
        { sortOrder: 1 }
      ),
      stage('c', [practice('p')], { sortOrder: 2 }),
    ]);
    expect(chosen?.image).toBe(`${CDN}/chosen/lg.webp`);
    expect(own?.image).toBe(`${CDN}/own/lg.webp`);
    expect(first?.image).toBe(`${CDN}/p/lg.webp`);
    expect(none?.image).toBeNull();
  });

  it('the last is the return, and the one before it the deepest', () => {
    const all = stagesOf(
      ['a', 'b', 'c', 'd'].map((n, i) => stage(n, [], { sortOrder: i }))
    );
    expect(all.map((s) => s.dawn)).toEqual([0, 0, 0, 1]);
    const [a, b, c] = all.map((s) => s.depth);
    expect(a).toBeLessThan(b as number);
    expect(b).toBeLessThan(c as number);
  });
});

describe('the ways in', () => {
  const waysOf = (o: CourseOffer | null, sections: Raw[] = []) => {
    const doc = read(sections, { offer: o });
    return doc.offer.state === 'open' ? doc.offer.ways : doc.offer.state;
  };

  it('come lowest by the month first, and what is paid once last', () => {
    const ways = waysOf(
      offer({
        paths: ['purchase', 'subscription', 'tier'],
        purchase: { priceCents: 87600 },
        subscription: PLAN,
        tiers: [SOUL_PATH],
      })
    );
    expect(ways).toMatchObject([
      { id: 'month', pathId: 'subscription-monthly', short: '£7 a month' },
      { id: 'member', pathId: 'tier:t1', name: 'Soul Path', price: '£15' },
      { id: 'year', pathId: 'subscription-annual', short: '£70 a year' },
      { id: 'once', pathId: 'purchase', short: '£876' },
    ]);
  });

  it('are exactly the checkout’s own, by its own ids', () => {
    const all = offer({
      paths: ['purchase', 'subscription', 'tier'],
      purchase: { priceCents: 4950 },
      subscription: PLAN,
      tiers: [SOUL_PATH, { ...SOUL_PATH, tierId: 't2', priceMonthly: 900 }],
    });
    const ways = waysOf(all);
    if (typeof ways === 'string') throw new Error(ways);
    const theirs = deriveOfferPaths(all, COURSE);
    expect(ways.map((w) => w.pathId).sort()).toEqual(
      theirs.map((p) => p.id).sort()
    );
    for (const way of ways)
      expect(way.price).toBe(
        theirs.find((p) => p.id === way.pathId)?.priceLabel
      );
  });

  it('are said the same from what the checkout holds: its paths and the title', () => {
    const all = offer({
      paths: ['purchase', 'subscription', 'tier'],
      purchase: { priceCents: 4950 },
      subscription: PLAN,
      tiers: [SOUL_PATH],
    });
    const named: Raw = {
      type: 'pricing',
      props: {
        offers: [{ id: 'subscription-annual', name: 'A year of it' }],
      },
    };
    for (const sections of [[], [named]]) {
      const held = page(sections, { offer: all });
      const ways = waysSaid(
        deriveOfferPathsForPage(all, COURSE, [...held.sections]),
        COURSE
      );
      expect(portalDocumentOf(held).offer).toEqual({ state: 'open', ways });
      expect(ways.map((way) => [way.name, way.own])).toEqual([
        ['This portal, by the month', false],
        ['Soul Path', true],
        sections.length
          ? ['A year of it', true]
          : ['This portal, for a year', false],
        ['Buy it once', false],
      ]);
    }
    expect(waysSaid([], COURSE)).toEqual([]);
  });

  it('never offer a price that is not open: only what `paths` lists counts', () => {
    expect(
      waysOf(
        offer({
          paths: ['tier'],
          purchase: { priceCents: 87600 },
          subscription: PLAN,
          tiers: [SOUL_PATH],
        })
      )
    ).toMatchObject([{ id: 'member' }]);
  });

  it('take no price and no way in from typed text', () => {
    const typed: Raw = {
      type: 'pricing',
      props: {
        offers: [
          { id: 'purchase', name: 'The whole of it', priceLabel: '£1' },
          { id: 'made-up', name: 'Free for ever', priceLabel: '£0' },
        ],
      },
    };
    const ways = waysOf(
      offer({ paths: ['purchase'], purchase: { priceCents: 87600 } }),
      [typed]
    );
    expect(ways).toMatchObject([{ name: 'The whole of it', price: '£876' }]);
    expect(waysOf(offer(), [typed])).toBe('closed');
  });

  it('an offer that could not be read is not an offer with nothing in it', () => {
    expect(waysOf(null)).toBe('unread');
    expect(waysOf(offer())).toBe('closed');
  });

  it('one taken off sale is closed, whatever offer is kept or was not read', () => {
    const open = offer({ paths: ['purchase'], purchase: { priceCents: 6900 } });
    for (const kept of [open, null])
      expect(read([], { offer: kept, offSale: true }).offer).toEqual({
        state: 'closed',
        offSale: true,
      });
    expect(read([], { offer: open, offSale: false }).offer.state).toBe('open');
    // Somebody who has it hears of their payment first.
    const held = read([], { offSale: true, hold: 'purchase_dispute' });
    expect(held.offer.state).toBe('paused');
  });

  it('nobody with a disputed payment is offered it again, whatever is open', () => {
    for (const hold of ['purchase_dispute', 'subscription_dispute'] as const) {
      const doc = read([], { hold });
      expect(doc.offer.state).toBe('paused');
      expect(JSON.stringify(doc)).not.toContain('£');
    }
  });
});

describe('the film', () => {
  const film = (
    filmsAttached: SalesInput['course']['filmsAttached'],
    props = {}
  ) =>
    read([{ type: 'hero', props }], { course: { ...COURSE, filmsAttached } })
      .film;

  it('is the course’s own, else its opening clip, else none', () => {
    expect(film({ intro: true, reel: true, hero: true })).toBe('intro');
    expect(film({ intro: false, reel: true, hero: true })).toBe('hero');
    expect(film({ intro: false, reel: true, hero: false })).toBeNull();
    expect(film(undefined)).toBeNull();
  });

  it('stays away when the creator chose no moving opening', () => {
    const hero = { intro: false, reel: false, hero: true };
    expect(film(hero, { media: 'image' })).toBeNull();
    expect(film(hero, { media: 'none' })).toBeNull();
  });
});

describe('a page stored before the page kit', () => {
  it('says the same things in the old vocabulary', () => {
    const doc = read(
      [
        { type: 'hero', props: { eyebrow: 'A descent', sub: 'Slow work.' } },
        {
          type: 'ache',
          props: { heading: 'You are tired', body: 'And it is late.' },
        },
        {
          type: 'guide',
          props: { name: 'Nell Ashworth', role: 'Guide', quote: 'Stay.' },
        },
        { type: 'faq', props: { items: [{ q: 'Long?', a: 'No.' }] } },
      ],
      {},
      undefined
    );
    expect(doc.forYou).toEqual({
      say: 'You are tired',
      more: 'And it is late.',
    });
    expect(doc.guide).toEqual({
      name: 'Nell Ashworth',
      role: 'Guide',
      words: 'Stay.',
    });
  });
});

describe('a half-filled page', () => {
  it('leaves out what is not written, and never says a label with nothing under it', () => {
    const doc = read([
      { type: 'transformation', props: { heading: 'From here', after: [' '] } },
      { type: 'instructor', props: { role: 'Guide', quote: 'No name.' } },
      {
        type: 'faq',
        props: { items: [{ question: 'And?', answer: '' }, { answer: 'x' }] },
      },
      { type: 'testimonials', props: { heading: 'They said', items: [{}] } },
    ]);
    expect(doc.after).toEqual([]);
    expect(doc.guide).toBeNull();
    expect(doc.faq).toEqual([]);
    expect(doc.voices).toEqual([]);
  });

  it('a section the creator has hidden is not said', () => {
    const doc = read([
      { type: 'problem', enabled: false, props: { body: 'Hidden.' } },
      { type: 'instructor', enabled: false, props: { name: 'Nell' } },
    ]);
    expect(JSON.stringify(doc)).not.toContain('Hidden');
    expect(doc.guide).toBeNull();
  });

  it('a guide with a story and no quote is heard in the story’s first sentences', () => {
    const body = `${'I went first. '.repeat(30)}Then you.`;
    const doc = read([{ type: 'instructor', props: { name: 'Nell', body } }]);
    expect(doc.guide?.words?.length).toBeLessThanOrEqual(280);
    expect(doc.guide?.words?.endsWith('first.')).toBe(true);
  });

  it('says what to have ready as it was written, and nothing when that is blank', () => {
    const needs = (written?: string | null) =>
      portalDocumentOf({ ...PORTALS.half, needs: written }).needs;
    expect(needs(' A quiet room, and a candle. ')).toBe(
      'A quiet room, and a candle.'
    );
    expect([needs('  '), needs(''), needs(null), needs()]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it('nothing but a title still gives a whole document', () => {
    const doc = read([], {
      course: {
        title: 'Test',
        lede: null,
        kicker: null,
        heroImageUrl: null,
        coverImageUrl: null,
      },
      stages: [],
      offer: null,
      orgName: '',
    });
    expect(doc).toEqual({
      org: '',
      title: 'Test',
      line: null,
      forYou: null,
      after: [],
      needs: null,
      guide: null,
      film: null,
      stages: [],
      totals: { stages: 0, practices: 0, min: null },
      voices: [],
      faq: [],
      cover: null,
      offer: { state: 'unread' },
    });
  });

  it('sections that are not what they say they are do not break it', () => {
    const odd = [
      { type: 'hero', props: { eyebrow: 7, body: ['x'], heading: null } },
      { type: 'faq', props: { items: 'none' } },
      { type: 'transformation', props: { after: { 0: 'x' } } },
      { type: 'instructor', props: { name: {} } },
      { type: 'nobody-knows' },
    ] as Raw[];
    expect(() => read(odd)).not.toThrow();
    expect(read(odd).title).toBe('Bone Deep');
  });
});

describe('words nobody chose', () => {
  const about = { courseTitle: COURSE.title, courseLede: null };
  const made = SECTION_TYPE_IDS.map((type) => starterSection(type, about));

  it('are left out: a page made and never written in is the portal alone', () => {
    const doc = portalDocumentOf({ ...page([]), sections: made });
    expect(doc).toEqual(portalDocumentOf(page([])));
    expect(doc.stages).toHaveLength(2);
    expect(doc.offer.state).toBe('open');
  });

  it('go one by one: what the creator changed stays', () => {
    const doc = portalDocumentOf({
      ...page([]),
      sections: made.map((section) =>
        section.type === 'problem'
          ? {
              ...section,
              props: { ...section.props, heading: 'You are tired' },
            }
          : section.type === 'instructor'
            ? { ...section, props: { ...section.props, name: 'Nell' } }
            : section
      ),
    });
    expect(doc.forYou).toEqual({ say: 'You are tired', more: null });
    expect(doc.guide).toEqual({ name: 'Nell', role: null, words: null });
    expect(doc.after).toEqual([]);
  });
});

describe('the cover', () => {
  it('comes at its largest, with its size when the address records it', () => {
    expect(read([]).cover).toEqual({
      src: `${CDN}/1600x900-0a1b2c3d/xl.webp`,
      width: 1600,
      height: 900,
      drawn: null,
    });
    const plain = { ...COURSE, coverImageUrl: `${CDN}/portal/md.webp` };
    expect(read([], { course: plain }).cover).toEqual({
      src: `${CDN}/portal/lg.webp`,
      width: null,
      height: null,
      drawn: null,
    });
  });

  it('brings the drawing made from it, for either ground, or neither', () => {
    const pair = { paper: `${CDN}/p.webp`, dark: `${CDN}/d.webp` };
    const drawn = (coverEngraving: SalesInput['course']['coverEngraving']) =>
      read([], { course: { ...COURSE, coverEngraving } }).cover?.drawn;
    expect(drawn({ ...pair, inks: 'ink1' })).toEqual(pair);
    expect(drawn(null)).toBeNull();
    expect(drawn({ ...pair, dark: '', inks: 'ink1' })).toBeNull();
  });
});
