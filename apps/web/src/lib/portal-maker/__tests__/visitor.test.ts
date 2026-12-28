/**
 * What visitors would see of a portal still in the maker, asked of the two
 * functions their pages are really made with.
 */
import type { PortalDoc, PortalPieceNamed } from '@codex/shared-types';
import { describe, expect, it } from 'vitest';
import { salesPageOf } from '$lib/portals/sales/chapters';
import { portalDocumentOf } from '$lib/portals/sales/document';
import { type Around, saidOf, salesInputOf, TODAY, todayOf } from '../visitor';

const DRAWN = 'touch';
const doc = (over: Partial<PortalDoc> = {}): PortalDoc => ({
  title: 'Quiet water',
  line: 'Ten nights by the river.',
  forYou: 'You have not slept well.\nNot for months, and nobody knows.',
  after: ['You sleep.', 'You wake slowly.'],
  needs: '',
  guide: {
    name: 'Bruce',
    role: 'Guide',
    words: 'Come as you are.',
    picture: null,
  },
  voices: [{ text: 'It changed my nights.', by: 'Ana' }],
  faq: [{ question: 'How long is it?', answer: 'Ten nights.' }],
  off: [],
  page: null,
  choices: {},
  cover: null,
  firstPicture: null,
  film: null,
  searchWords: { title: '', line: '' },
  stages: [
    {
      id: 's1',
      name: 'Arrive',
      gloss: 'Put it down.',
      about: '',
      picture: null,
      practices: [{ content: 'c1', tryIt: false }],
    },
    { id: 's2', name: '', gloss: '', about: '', picture: null, practices: [] },
  ],
  price: { once: 5000, monthly: 1200, yearly: 12000, memberships: ['t1'] },
  payWords: { ways: {}, best: null, note: '' },
  ours: [],
  oldWords: [],
  ...over,
});
const piece = (over: Partial<PortalPieceNamed> = {}): PortalPieceNamed => ({
  title: 'First breath',
  kind: 'audio',
  minutes: 12,
  picture: null,
  published: true,
  leavesLibrary: false,
  portalsOnly: false,
  gone: false,
  left: false,
  ...over,
});
const around = (over: Partial<Around> = {}): Around => ({
  id: 'p1',
  orgId: 'o1',
  orgName: 'MARROW',
  pictures: {},
  pieces: { c1: piece() },
  memberships: [
    {
      id: 't1',
      name: 'Inner circle',
      monthly: 2500,
      yearly: 25000,
      hidden: false,
    },
  ],
  ...over,
});
const drawn = (d: PortalDoc, a = around()) =>
  portalDocumentOf(salesInputOf(d, a, { page: DRAWN }));
const today = (d: PortalDoc, a = around()) =>
  salesPageOf(salesInputOf(d, a, { page: TODAY })).chapters;
const kinds = (d: PortalDoc) => today(d).map((c) => c.kind);
const chapter = (d: PortalDoc, kind: string) =>
  today(d).find((c) => c.kind === kind) as unknown as Record<string, unknown>;

describe('a portal that is only a name', () => {
  const bare = doc({
    line: '',
    forYou: '',
    after: [],
    guide: { name: '', role: '', words: '', picture: null },
    voices: [],
    faq: [],
    stages: [],
    price: { once: null, monthly: null, yearly: null, memberships: [] },
  });
  it('is a page on both, with its name and nothing invented', () => {
    expect(drawn(bare)).toMatchObject({
      title: 'Quiet water',
      line: null,
      forYou: null,
      after: [],
      guide: null,
      stages: [],
      voices: [],
      faq: [],
      offer: { state: 'closed' },
    });
    expect(kinds(bare)).toEqual(['film', 'price']);
  });
});

describe('the words', () => {
  it('stand where a drawn page looks for them', () => {
    expect(drawn(doc())).toMatchObject({
      line: 'Ten nights by the river.',
      forYou: {
        say: 'You have not slept well.',
        more: 'Not for months, and nobody knows.',
      },
      after: [{ text: 'You sleep.' }, { text: 'You wake slowly.' }],
      guide: { name: 'Bruce', role: 'Guide', words: 'Come as you are.' },
      voices: [{ text: 'It changed my nights.', by: 'Ana' }],
      faq: [{ q: 'How long is it?', a: 'Ten nights.' }],
    });
  });

  it('say what to have ready on a drawn page, with who it is for', () => {
    const needs = 'A candle.';
    expect(drawn(doc({ needs }))).toMatchObject({ needs });
    expect(drawn(doc())).toMatchObject({ needs: null });
    expect(drawn(doc({ needs, off: ['why'] }))).toMatchObject({ needs: null });
    expect(drawn(doc({ needs, ours: [needs] }))).toMatchObject({ needs: null });
  });

  it('stand where today’s page looks for them, the first line as the large one', () => {
    expect(chapter(doc(), 'ache')).toMatchObject({
      heading: 'You have not slept well.',
      body: expect.objectContaining({}),
    });
    expect(kinds(doc())).toEqual([
      'film',
      'ache',
      'turn',
      'stage',
      'stage',
      'guide',
      'proof',
      'faq',
      'price',
    ]);
  });

  it('never makes a title of one long text', () => {
    const long = `${'A sentence of theirs. '.repeat(9)}`;
    expect(saidOf(long)).toEqual({ large: '', rest: long.trim() });
    expect(saidOf('Short.')).toEqual({ large: 'Short.', rest: '' });
    expect(saidOf('One\nTwo\nThree')).toEqual({
      large: 'One',
      rest: 'Two\nThree',
    });
  });
});

describe('parts left off', () => {
  it('are not given to the page, and stay in the document', () => {
    const off = doc({ off: ['why', 'guide', 'voices', 'faq'] });
    expect(drawn(off)).toMatchObject({
      forYou: null,
      after: [],
      guide: null,
      voices: [],
      faq: [],
    });
    expect(off.guide.name).toBe('Bruce');
  });

  it('leaves before and after to today’s page’s own switch', () => {
    expect(kinds(doc({ off: ['why'] }))).toContain('turn');
    expect(kinds(doc({ choices: { today: { turn: false } } }))).not.toContain(
      'turn'
    );
  });
});

describe('what only today’s page asks', () => {
  const choices = {
    today: {
      over: 'A portal for the tired',
      signs: ['You wake at four.'],
      before: ['You lie awake.'],
      feels: [{ title: 'Lighter', line: 'By the third night.' }],
      story: 'I began in 2009.',
      credentials: ['Teacher for ten years'],
      reel: 'm1',
      priceTitle: 'Begin tonight',
      lettered: true,
    },
  };
  it('is shown there', () => {
    const d = doc({ choices });
    expect(kinds(d)).toEqual(
      expect.arrayContaining(['ache', 'turn', 'feel', 'reel', 'guide', 'price'])
    );
    expect(chapter(d, 'film')).toMatchObject({
      eyebrow: 'A portal for the tired',
      lettered: true,
    });
    expect(chapter(d, 'guide')).toMatchObject({
      story: 'I began in 2009.',
      credentials: ['Teacher for ten years'],
    });
    expect(chapter(d, 'price')).toMatchObject({ heading: 'Begin tonight' });
  });

  it('never reaches a drawn page', () => {
    expect(drawn(doc({ choices }))).toEqual(drawn(doc()));
    const lineless = doc({ choices, line: '' });
    expect(drawn(lineless).line).toBeNull();
  });

  it('counts an answer of the wrong kind as none', () => {
    expect(
      todayOf({
        choices: {
          today: { signs: 'one', turn: 'no', feels: ['x'], over: null },
        },
      })
    ).toMatchObject({ signs: [], turn: true, feels: [], over: '' });
  });
});

it('counts an answer of another kind as none, a picture where lines are asked for too', () => {
  const picture = { key: 'k', w: 1, h: 1 };
  const today = todayOf({
    choices: { today: { signs: picture, over: ['a'], feels: 'x' } },
  });
  expect([today.signs, today.over, today.feels]).toEqual([[], '', []]);
});

describe('our own starter sentences', () => {
  const OURS = 'Everything you need to begin, in one place.';
  const d = doc({ line: OURS, after: [OURS, 'Theirs.'], ours: [OURS] });
  it('stay on today’s page, and are skipped by a drawn one', () => {
    expect(JSON.stringify(chapter(d, 'film'))).toContain(OURS);
    expect(drawn(d)).toMatchObject({
      line: null,
      after: [{ text: 'Theirs.' }],
    });
  });

  it('are the creator’s from the first letter they change', () => {
    const changed = `${OURS.slice(0, -1)}!`;
    expect(drawn(doc({ line: changed, ours: [OURS] })).line).toBe(changed);
  });
});

describe('the path', () => {
  it('keeps an unnamed and an empty stage in their places', () => {
    expect(drawn(doc()).stages).toMatchObject([
      {
        name: 'Arrive',
        named: true,
        practices: [{ title: 'First breath', min: 12 }],
      },
      { name: 'Stage II', named: false, practices: [] },
    ]);
  });

  it.each([
    ['deleted', { gone: true }],
    ['not published', { published: false }],
  ])('shows visitors no practice that is %s', (_, over) => {
    const a = around({ pieces: { c1: piece(over) } });
    expect(drawn(doc(), a).stages[0].practices).toEqual([]);
    expect(drawn(doc(), around({ pieces: {} })).stages[0].practices).toEqual(
      []
    );
  });

  it('says no length where one isn’t known', () => {
    const a = around({ pieces: { c1: piece({ minutes: null }) } });
    expect(drawn(doc(), a).totals).toMatchObject({ practices: 1, min: null });
  });

  it('takes the stage’s own picture before its practice’s', () => {
    const pictures = { 'k/own': 'https://cdn.test/k/own/lg.webp' };
    const d = doc();
    d.stages[0].picture = { key: 'k/own', w: null, h: null };
    const a = around({
      pictures,
      pieces: { c1: piece({ picture: 'https://cdn.test/thumb/lg.webp' }) },
    });
    expect(drawn(d, a).stages[0].image).toContain('k/own');
    expect(drawn(doc(), a).stages[0].image).toContain('thumb');
  });
});

describe('the ways in', () => {
  const ways = (price: Partial<PortalDoc['price']>) => {
    const { offer } = drawn(doc({ price: { ...doc().price, ...price } }));
    return offer.state === 'open'
      ? offer.ways.map((way) => way.short)
      : offer.state;
  };
  // A membership is offered by the month, as everywhere on the site.
  it('are the ones it is sold by, at the draft’s prices', () => {
    expect(ways({})).toEqual([
      '£12 a month',
      '£25 a month',
      '£120 a year',
      '£50',
    ]);
    expect(ways({ once: null, memberships: [] })).toEqual([
      '£12 a month',
      '£120 a year',
    ]);
  });

  it('leaves out a month without its year, and a membership that is gone', () => {
    expect(ways({ yearly: null, once: null, memberships: ['old'] })).toBe(
      'closed'
    );
    // One that is not sold any more is no way in for a visitor either.
    const [inner] = around().memberships;
    const only = doc({
      price: { once: null, monthly: null, yearly: null, memberships: ['t1'] },
    });
    expect(
      salesInputOf(
        only,
        { ...around(), memberships: [{ ...inner, hidden: true }] },
        { page: DRAWN }
      ).offer
    ).toMatchObject({ paths: [], tiers: [] });
    const month = doc({
      price: { once: null, monthly: 1200, yearly: null, memberships: [] },
    });
    expect(salesInputOf(month, around(), { page: DRAWN }).offer).toMatchObject({
      paths: [],
      subscription: null,
    });
  });
});

describe('the cover', () => {
  const cover = { key: 'covers/p1', w: 1280, h: 720, drawn: 'red-0a1b2c3d' };
  const pictures = { 'covers/p1': 'https://cdn.test/covers/p1/lg.webp' };
  it('brings its two drawings from beside it', () => {
    expect(drawn(doc({ cover }), around({ pictures })).cover?.drawn).toEqual({
      paper: 'https://cdn.test/covers/p1/red-0a1b2c3d-paper.webp',
      dark: 'https://cdn.test/covers/p1/red-0a1b2c3d-dark.webp',
    });
  });

  it('is only the picture when it isn’t drawn, and nothing without an address', () => {
    const plain = { ...cover, drawn: null };
    expect(
      drawn(doc({ cover: plain }), around({ pictures })).cover?.drawn
    ).toBeNull();
    expect(drawn(doc({ cover })).cover).toBeNull();
  });
});
