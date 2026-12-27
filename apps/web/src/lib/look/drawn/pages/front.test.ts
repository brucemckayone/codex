import { describe, expect, it } from 'vitest';
import type {
  FrontPortalRow,
  PersonRow,
  TopicRow,
} from '$lib/front/front-data';
import type { FrontCounts, FrontPiece } from '$lib/front/front-model';
import type { FrontPage } from '$lib/front/front-page';
import {
  aboutPiece,
  beginSays,
  carrierOf,
  countsKnown,
  drawnFront,
  howMuch,
  lastLines,
  linesUnderName,
  needsOf,
  openOnJoining,
  portalsOf,
  toTry,
  waysIn,
} from './front';

const counts = (more: Partial<FrontCounts> = {}): FrontCounts => ({
  pieces: 29,
  films: 7,
  recordings: 7,
  essays: 15,
  portals: 4,
  people: 1,
  hours: 1,
  ...more,
});
/** The space's totals not read: nobody, and as many as were sent. */
const unread = (pieces: number) => counts({ pieces, people: 0 });
const piece = (id: string, more: Partial<FrontPiece> = {}): FrontPiece => ({
  id,
  slug: id,
  title: id,
  kind: 'video',
  image: { src: `/${id}.webp`, w: 16, h: 9 },
  seconds: 1200,
  by: null,
  topic: null,
  access: 'free',
  priceCents: null,
  preview: false,
  publishedAt: null,
  desc: null,
  ...more,
});
const topic = (slug: string, more: Partial<TopicRow> = {}): TopicRow => ({
  id: slug,
  name: slug.toUpperCase(),
  slug,
  description: null,
  coverImageUrl: null,
  contentCount: 3,
  ...more,
});
const row = (
  id: string,
  more: Partial<FrontPortalRow> = {}
): FrontPortalRow => ({
  pageId: id,
  slug: id,
  title: id,
  kicker: null,
  tagline: null,
  priceCents: null,
  stageCount: 3,
  practiceCount: 4,
  featured: false,
  coverImageUrl: null,
  world: null,
  lettered: false,
  ...more,
});
const person = (more: Partial<PersonRow> = {}): PersonRow => ({
  id: 'p',
  name: 'Ada Moss',
  username: null,
  avatarUrl: null,
  bio: 'Works with clay. Lives by the sea. Teaches slowly.',
  contentCount: 3,
  ...more,
});
const front = (input: Partial<FrontPage['input']> = {}): FrontPage =>
  ({
    org: { id: 'o', name: 'MARROW', logoUrl: null },
    input: {
      name: 'MARROW',
      line: 'What the space says of itself',
      settings: { focus: 'mixed', lead: 'idea' },
      pieces: [],
      catalogue: { joinCount: 17, cheapestCents: 499 },
      portals: [],
      counts: counts(),
      plans: { monthlyCents: 1500, yearlyCents: 14400 },
      picture: null,
      film: null,
      leadTopics: null,
      leadPeople: null,
      ...input,
    },
    portalRows: [],
  }) as unknown as FrontPage;

describe('a number that was not read is not said', () => {
  it('knows the totals from the pieces that were sent in their place', () => {
    expect(countsKnown(counts())).toBe(true);
    expect(countsKnown(unread(50))).toBe(false);
    // Fewer than were asked for is all of them.
    expect(countsKnown(unread(12))).toBe(true);
    expect(countsKnown(counts({ pieces: 0, people: 0 }))).toBe(false);
  });

  it('says how much there is only when it is known', () => {
    expect(howMuch(counts(), 4)).toBe(
      '29 films, recordings and reads, and four portals that go deeper.'
    );
    expect(howMuch(counts(), 1)).toMatch(/and one portal that goes deeper\.$/);
    expect(howMuch(counts(), 0)).toBe('29 films, recordings and reads.');
    // Twelve were asked for: there may be more.
    expect(howMuch(counts(), 12)).toBe('29 films, recordings and reads.');
    expect(howMuch(unread(50), 4)).toBe('');
    expect(howMuch(counts({ pieces: 5 }), 4)).toBe('');
    expect(howMuch(counts({ pieces: 6 }), 0)).toMatch(/^6 films/);
  });

  it('names only the kinds there are', () => {
    expect(howMuch(counts({ recordings: 0 }), 0)).toBe('29 films and reads.');
  });

  it('says how many open on joining only when every piece was read', () => {
    const some = { joinCount: 17, cheapestCents: null };
    expect(openOnJoining(counts(), some)).toBe(17);
    expect(openOnJoining(counts({ pieces: 50 }), some)).toBe(17);
    expect(openOnJoining(counts({ pieces: 51 }), some)).toBeNull();
    expect(openOnJoining(unread(50), some)).toBeNull();
    // None, or the pieces were not read: never "0 pieces open".
    expect(openOnJoining(counts(), { ...some, joinCount: 0 })).toBeNull();
  });

  it('says it under Begin, in the right number', () => {
    expect(beginSays(17)).toBe('No card. 17 pieces open straight away.');
    expect(beginSays(1)).toBe('No card. One piece opens straight away.');
    expect(beginSays(null)).toBe('No card.');
  });
});

describe('the words under the name', () => {
  const lines = (settings: object, people = [person()]) =>
    linesUnderName(
      settings,
      counts(),
      4,
      people.map((one) => ({
        ...one,
        first: '',
        image: null,
        craft: null,
        count: 1,
      }))
    );

  it('are ours until the creator writes some', () => {
    expect(lines({})).toEqual({
      line: 'A living archive for coming home to your body, and to the earth it belongs to.',
      what: 'Films, recordings, reads and portals with Ada Moss.',
    });
    expect(lines({ say: ' Come in ' }).line).toBe('Come in');
    expect(lines({ line: 'Slowly' }).line).toBe('Slowly');
    expect(lines({ say: 'Come in', line: 'Slowly' })).toEqual({
      line: 'Come in',
      what: 'Slowly',
    });
  });

  it('name nobody when several make it, or when they were not read', () => {
    const nobody = 'Films, recordings, reads and portals.';
    expect(lines({}, [person(), person({ id: 'q' })]).what).toBe(nobody);
    expect(linesUnderName({}, counts(), 4, null).what).toBe(nobody);
  });

  it('leave the second out when there is nothing to name', () => {
    const none = counts({ films: 0, recordings: 0, essays: 0 });
    expect(linesUnderName({}, none, 0, null).what).toBe('');
  });
});

describe('what somebody needs', () => {
  it('is the topics that hold something, in their order, six at most', () => {
    const many = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((slug) => topic(slug));
    const { needs, more } = needsOf(
      [topic('empty', { contentCount: 0 }), ...many],
      counts()
    );
    expect(needs.map((need) => need.head).join('')).toBe('ABCDEF');
    expect(more).toBe(7);
    expect(needsOf(many.slice(0, 6), counts()).more).toBeNull();
  });

  it('puts the creator’s words first, then ours, then only the name', () => {
    const { needs } = needsOf(
      [
        topic('healing', { leadIn: 'To be whole' }),
        topic('breathwork', { leadIn: ' ' }),
        topic('other'),
      ],
      counts()
    );
    expect(needs.map(({ head, name }) => [head, name])).toEqual([
      ['To be whole', 'HEALING'],
      ['To settle', 'BREATHWORK'],
      ['OTHER', null],
    ]);
    expect(needs[0]?.href).toBe('/explore?category=healing');
  });

  it('is the kinds there are when the topics were not read, or are one', () => {
    for (const topics of [null, [], [topic('one')]]) {
      const { needs } = needsOf(topics, counts({ recordings: 0 }));
      expect(needs.map(({ head, name }) => [head, name])).toEqual([
        ['To watch', 'Seven films'],
        ['To read', '15 reads'],
        ['To go deeper', 'Four portals'],
      ]);
    }
    // Their number is not said when it is only how many were sent.
    expect(needsOf(null, unread(50)).needs[0]?.name).toBeNull();
  });
});

describe('one to try', () => {
  it('is a film with thirty seconds to play before any other', () => {
    const { lead, beside } = toTry([
      piece('read', { kind: 'article' }),
      piece('film'),
      piece('shown', { preview: true }),
      piece('sound', { kind: 'audio', preview: true }),
    ]);
    expect(lead?.id).toBe('shown');
    expect(beside.map((one) => one.id)).toEqual(['read', 'film']);
  });

  it('falls to a film, to what can be played, to what has a picture', () => {
    const read = piece('read', { kind: 'article' });
    const sound = piece('sound', { kind: 'audio', preview: true });
    expect(toTry([read, sound, piece('film')]).lead?.id).toBe('film');
    expect(toTry([read, sound]).lead?.id).toBe('sound');
    expect(toTry([read]).lead?.id).toBe('read');
    expect(toTry([piece('blank', { image: null })])).toEqual({
      lead: null,
      beside: [],
    });
  });

  it('never shows one of the quiet five large, nor first beside it', () => {
    const { lead, beside } = toTry([
      piece('held', { preview: true }),
      piece('film'),
      piece('read'),
    ]);
    expect(lead?.id).toBe('film');
    expect(beside.map((one) => one.id)).toEqual(['read', 'held']);
    expect(toTry([piece('held')]).lead).toBeNull();
  });

  it('says what it is and how it is had', () => {
    expect(aboutPiece(piece('film'))).toBe('Film, 20 min. Free once you join.');
    expect(aboutPiece(piece('film', { seconds: null }))).toBe(
      'Film. Free once you join.'
    );
  });
});

describe('whose it is', () => {
  const people = [person(), person({ id: 'q', name: 'Bo' })].map((one) => ({
    ...one,
    first: '',
    image: null,
    craft: null,
    count: 1,
  }));

  it('is the first of them, in their own words', () => {
    const carrier = carrierOf(people, {});
    expect(carrier).toMatchObject({
      say: 'Works with clay.',
      note: [],
      about: 'Lives by the sea. Teaches slowly.',
    });
    expect(carrier?.others.map((one) => one.name)).toEqual(['Bo']);
  });

  it('lets their note speak in place of the rest', () => {
    expect(carrierOf(people, { note: ['Hello.', ' '] })).toMatchObject({
      say: 'Works with clay.',
      note: ['Hello.'],
      about: '',
    });
  });

  it('is nobody when it is switched off, or nobody is there', () => {
    expect(carrierOf(people, { off: ['who'] })).toBeNull();
    expect(carrierOf([], {})).toBeNull();
  });

  it('tells not read from nobody', () => {
    const reads = { topics: [], tiers: [], failed: [] };
    const lost = drawnFront(front(), { ...reads, people: null });
    expect([lost.carrier, lost.carrierLost]).toEqual([null, true]);
    const none = drawnFront(front(), { ...reads, people: [] });
    expect([none.carrier, none.carrierLost]).toEqual([null, false]);
    const off = front({
      settings: { focus: 'mixed', lead: 'idea', off: ['who'] },
    } as never);
    expect(drawnFront(off, { ...reads, people: null }).carrierLost).toBe(false);
  });
});

describe('the portals', () => {
  it('are the featured one whole, three beside it, and how many there are', () => {
    const rows = ['a', 'b', 'c', 'd', 'e'].map((id) =>
      row(id, { featured: id === 'c' })
    );
    const { flag, others, all } = portalsOf(rows, true);
    expect(flag?.portal.id).toBe('c');
    expect(others.map((one) => one.portal.id)).toEqual(['a', 'b', 'd']);
    expect(all).toBe(5);
    expect(portalsOf(rows.slice(0, 4), true).all).toBeNull();
    expect(portalsOf([], true)).toEqual({ flag: null, others: [], all: null });
  });

  it('say what they hold and how they are had', () => {
    const say = (more: Partial<FrontPortalRow>, plans = true) =>
      portalsOf([row('a', more)], plans).flag?.say;
    expect(say({ onPlan: true })).toBe(
      'Three stages, four practices. With membership.'
    );
    expect(say({})).toBe('Three stages, four practices.');
    expect(say({ priceCents: 6900 })).toBe(
      'Three stages, four practices. £69 to keep.'
    );
    // No price and no plan that was read: nothing is promised.
    expect(say({ onPlan: true }, false)).toBe('Three stages, four practices.');
    expect(say({ onPlan: true, stageCount: 0, practiceCount: 0 })).toBe(
      'With membership.'
    );
  });
});

describe('how to come in', () => {
  const tiers = [{}];

  it('has a price for what is known', () => {
    expect(waysIn(front(), tiers)).toEqual({
      free: '17 pieces to play and read, and a library of your own.',
      keep: 'From £4.99',
      stay: '£15 a month',
    });
  });

  it('keeps the way and drops the price when there may be a lower one', () => {
    const large = front({ counts: counts({ pieces: 200 }) });
    expect(waysIn(large, tiers)).toMatchObject({
      free: 'Pieces to play and read, and a library of your own.',
      keep: 'To keep',
    });
  });

  it('has no way to keep when nothing is sold', () => {
    const none = front({ catalogue: { joinCount: 1, cheapestCents: null } });
    expect(waysIn(none, tiers)).toMatchObject({
      free: 'One piece to play or read, and a library of your own.',
      keep: null,
    });
  });

  it('tells a membership not read from none', () => {
    const none = front({ plans: null });
    expect(waysIn(none, []).stay).toBeNull();
    expect(waysIn(none, null).stay).toBe('Membership');
  });
});

describe('the last lines', () => {
  const quotes = [{ text: 'It held me.', by: 'Sam', agreed: true }] as never;

  it('are what people said, when there is any', () => {
    expect(lastLines({ quotes })).toEqual([{ text: 'It held me.', by: 'Sam' }]);
  });

  it('are ours when there is none, or it is switched off', () => {
    const ours = ['Feel the ground beneath you.', 'Let your breath deepen.'];
    expect(lastLines({}).map((one) => one.text)).toEqual(ours);
    expect(lastLines({ quotes, off: ['proof'] }).map((o) => o.text)).toEqual(
      ours
    );
  });
});
