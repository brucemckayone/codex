import { describe, expect, it } from 'vitest';
import type { Piece } from '$lib/kinds/filters';
import * as m from '$paraglide/messages';
import { aPiece, FOLLOWER, SOLD, WITH_PLAN } from './__fixtures__/pieces';
import { type Chosen, NOTHING } from './choose';
import { type Choosing, groupsOf, hereWords, nameOf, takenOf } from './groups';

const TOPICS = [
  { slug: 'healing', name: 'Healing' },
  { slug: 'breath', name: 'Breath' },
];
const PIECES: Piece[] = [
  aPiece('a', { featured: true }),
  aPiece('b', { contentType: 'audio', categorySlugs: ['breath'], ...SOLD }),
  aPiece('c', { contentType: 'written', durationSeconds: null }),
  aPiece('d', { categorySlugs: [], ...WITH_PLAN, ...{ isPurchasable: false } }),
];

const of = (
  chosen: Partial<Chosen> = {},
  over: Partial<Choosing> = {}
): Choosing => ({
  chosen: { ...NOTHING, ...chosen },
  pieces: PIECES,
  ground: { access: { ok: true, value: FOLLOWER }, topics: TOPICS },
  topics: TOPICS,
  makers: [{ id: 'luzura', name: 'Luzura Peralta' }],
  org: 'Of Blood and Bones',
  ...over,
});
const group = (choosing: Choosing, key: string) =>
  groupsOf(choosing).find((one) => one.key === key);
const counts = (choosing: Choosing, key: string) =>
  group(choosing, key)?.choices.map((c) => [c.label, c.count, c.on]);

describe('what can be chosen', () => {
  it('says what each choice would leave, and what no topic holds', () => {
    expect(counts(of(), 'topic')).toEqual([
      ['Healing', 2, false],
      ['Breath', 1, false],
      [m.drawn_explore_loose(), 1, false],
    ]);
    expect(counts(of(), 'who')).toEqual([
      [m.drawn_explore_open(), 2, false],
      [m.drawn_how_member(), 1, false],
      [m.drawn_explore_keep(), 1, false],
    ]);
  });

  it('counts with every other choice as it is, and presses off what is on', () => {
    const topic = group(of({ topic: 'healing', who: 'open' }), 'topic');
    const healing = topic?.choices.find(({ key }) => key === 'healing');
    expect(healing).toMatchObject({ on: true, count: 2 });
    expect(healing?.href).toBe('/explore?who=open');
    const breath = topic?.choices.find(({ key }) => key === 'breath');
    expect(breath).toMatchObject({ on: false, count: 0 });
  });

  it('leaves out a topic that holds nothing of the kind', () => {
    expect(counts(of({ kind: 'video' }), 'topic')).toEqual([
      ['Healing', 1, false],
      [m.drawn_explore_loose(), 1, false],
    ]);
    expect(group(of({ kind: 'video' }), 'topic')?.choices[0]?.href).toBe(
      '/watch?topic=healing'
    );
  });

  it('offers no choice that leaves nothing out, and no maker where there is one', () => {
    const plain = [aPiece('x'), aPiece('y')];
    const keys = groupsOf(of({}, { pieces: plain })).map(({ key }) => key);
    expect(keys).toEqual(['ord']);
  });

  it('never says who can open it when that was not read', () => {
    const unread = of(
      {},
      { ground: { access: { ok: false }, topics: TOPICS } }
    );
    expect(group(unread, 'who')).toBeUndefined();
  });

  it('says how many have no length', () => {
    expect(group(of(), 'len')?.note).toBe(m.drawn_explore_unknown_one());
  });

  it("stays in a topic's own page", () => {
    const here = of({ kind: 'video' }, { topics: [], inTopic: 'healing' });
    expect(group(here, 'topic')).toBeUndefined();
    expect(
      group(here, 'ord')?.choices.find(({ key }) => key === 'az')?.href
    ).toBe('/topics/healing?kind=video&ord=az');
  });
});

describe('what is on, in words', () => {
  it('names each choice, and where it is off', () => {
    const on = of({ kind: 'video', topic: 'healing', who: 'open', ord: 'az' });
    expect(takenOf(on).map(({ label, href }) => [label, href])).toEqual([
      ['Healing', '/watch?who=open&ord=az'],
      [m.drawn_explore_open(), '/watch?topic=healing&ord=az'],
      [m.drawn_explore_az(), '/watch?topic=healing&who=open'],
    ]);
  });

  it('names the list by its kind and topic, then by the rest', () => {
    const films = m.drawn_filter_films();
    expect(nameOf(of({ kind: 'video' }))).toBe(films);
    expect(nameOf(of({ kind: 'video', topic: 'healing', who: 'open' }))).toBe(
      m.drawn_explore_what_open({
        what: m.drawn_explore_kind_in({ kind: films, topic: 'Healing' }),
      })
    );
    expect(nameOf(of({ who: 'buy' }))).toBe(m.drawn_explore_keep());
    expect(nameOf(of({ ord: 'az' }))).toBe(m.drawn_explore_everything());
  });

  it('counts what is here, and never guesses what is open', () => {
    expect(hereWords(1, 1)).toBe(m.drawn_explore_here_one());
    expect(hereWords(3, 1)).toBe('Three things here, one open to you.');
    expect(hereWords(3, 0)).toBe('Three things here, none open to you.');
    expect(hereWords(3, null)).toBe('Three things here.');
  });
});
