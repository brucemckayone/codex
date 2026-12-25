import { describe, expect, it } from 'vitest';
import type { TopicPortal } from '$lib/topics/page';
import { aPiece, aTopic } from './__fixtures__/pieces';
import { NOTHING } from './choose';
import { waysIn } from './order';
import {
  holds,
  portalsFound,
  readVisitor,
  saidOf,
  type VisitorChosen,
  visitorAddress,
  visitorRows,
} from './visitor';

const PEOPLE = [{ id: 'u1', username: 'luzura' }];
const read = (query: string) => readVisitor(new URLSearchParams(query), PEOPLE);

describe("a visitor's address", () => {
  it.each([
    '/explore',
    '/explore?type=video',
    '/explore?category=sound-vibration',
    '/explore?type=audio&category=breath&sort=title',
    '/explore?creator=luzura&featured=true&sort=oldest',
    '/explore?who=member&len=short&q=grief',
  ])('says the same after it is read: %s', (address) => {
    const { searchParams } = new URL(address, 'http://a.test');
    expect(visitorAddress(readVisitor(searchParams, PEOPLE), PEOPLE)).toBe(
      address
    );
  });

  it('reads what it does not know as not chosen', () => {
    expect(read('type=portal&sort=popular&creator=nobody&page=4')).toEqual({
      ...NOTHING,
      q: '',
    });
  });

  it('never writes the words those inside have for a kind or a topic', () => {
    const address = visitorAddress(
      { ...NOTHING, kind: 'video', topic: 'breath' },
      PEOPLE
    );
    expect(address).toBe('/explore?type=video&category=breath');
  });
});

describe('words they type', () => {
  const piece = aPiece('Fire Ceremony at Dusk', {
    categorySlugs: ['ceremony'],
  });
  const said = saidOf(piece, { [piece.id]: 'Around the fire.' }, [
    { slug: 'ceremony', name: 'Ceremony', leadIn: 'To mark something' },
    { slug: 'breath', name: 'Breathwork' },
  ]);

  it('are looked for in the title, its line, its topics and its maker', () => {
    for (const q of ['dusk', 'around', 'mark', 'luzura', 'fire peralta']) {
      expect(holds(q, said), q).toBe(true);
    }
    expect(holds('breathwork', said)).toBe(false);
    expect(holds('fire water', said)).toBe(false);
  });
});

describe('portals among them', () => {
  const portal = (pageId: string, over: Partial<TopicPortal> = {}) =>
    ({
      pageId,
      title: 'Tending the Grief',
      tagline: null,
      kicker: null,
      stageNames: ['Arriving'],
      priceCents: null,
      featured: false,
      includedInTierIds: [],
      categorySlugs: ['healing'],
      ...over,
    }) as TopicPortal;
  const all = [
    portal('sold', { priceCents: 4900 }),
    portal('planned', { includedInTierIds: ['t'], categorySlugs: ['breath'] }),
  ];
  const pass = (over: Partial<VisitorChosen>) =>
    portalsFound(all, { ...NOTHING, q: '', ...over }).map((p) => p.pageId);

  it('pass by topic, by how they are had, and by their words', () => {
    expect(pass({})).toEqual(['sold', 'planned']);
    expect(pass({ topic: 'breath' })).toEqual(['planned']);
    expect(pass({ who: 'buy' })).toEqual(['sold']);
    expect(pass({ who: 'member' })).toEqual(['planned']);
    expect(pass({ q: 'arriving' })).toEqual(['sold', 'planned']);
  });

  it('are in no list of a kind, of a length, or of what is free', () => {
    expect(pass({ kind: 'video' })).toEqual([]);
    expect(pass({ len: 'short' })).toEqual([]);
    expect(pass({ who: 'open' })).toEqual([]);
  });
});

describe('the rows with nothing chosen', () => {
  const quiet = aPiece('a quiet one', {
    slug: 'limpia-energy-cleansing',
    publishedAt: '2027-01-01',
  });
  const films = Array.from({ length: 12 }, (_, i) => aPiece(`film ${i}`));
  const pieces = [quiet, ...films];
  const ways = waysIn([aTopic('healing')], pieces);
  const rows = visitorRows(pieces, ways, ({ id }) => id !== 'film 0');

  it('begin with the newest, and never with one of the quiet five', () => {
    expect(rows.fresh).toHaveLength(8);
    expect(rows.fresh[0]?.id).toBe('film 0');
    expect(rows.fresh).not.toContain(quiet);
  });

  it('give each piece its turn, and hold only what is free where that is said', () => {
    // What "New here" had no room for comes before what it showed.
    expect(rows.free.slice(0, 4).map(({ id }) => id)).toEqual([
      'film 8',
      'film 9',
      'film 10',
      'film 11',
    ]);
    expect(rows.free.map(({ id }) => id)).not.toContain('film 0');
    expect(rows.kinds.written).toEqual([]);
    expect(rows.topics[0]?.pieces).toHaveLength(8);
  });
});
