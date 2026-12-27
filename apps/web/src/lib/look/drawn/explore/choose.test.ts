import { describe, expect, it } from 'vitest';
import {
  aPiece,
  FOLLOWER,
  MEMBER,
  SOLD,
  WITH_PLAN,
} from './__fixtures__/pieces';
import {
  addressOf,
  type Chosen,
  fromToday,
  type Ground,
  inOrderOf,
  isList,
  NOTHING,
  narrowedBy,
  readChosen,
  stays,
  waysOf,
  widened,
} from './choose';

const params = (query: string) => new URLSearchParams(query);
const chosen = (over: Partial<Chosen>): Chosen => ({ ...NOTHING, ...over });
const ground = (over: Partial<Ground> = {}): Ground => ({
  access: { ok: true, value: FOLLOWER },
  topics: [{ slug: 'healing' }, { slug: 'breath' }],
  ...over,
});
const ids = (list: { id: string }[]) => list.map((piece) => piece.id);

describe('the address', () => {
  it('gives a kind its own place, and asks the rest after it', () => {
    expect(addressOf(NOTHING)).toBe('/explore');
    expect(addressOf(chosen({ kind: 'audio' }))).toBe('/listen');
    expect(
      addressOf(chosen({ kind: 'video', topic: 'healing', who: 'open' }))
    ).toBe('/watch?topic=healing&who=open');
  });

  it('is read back as it was written, whatever was chosen', () => {
    const all = chosen({
      kind: 'written',
      topic: 'breath',
      who: 'buy',
      len: 'mid',
      by: 'luzura',
      pick: true,
      ord: 'az',
      topics: true,
    });
    const url = new URL(addressOf(all), 'http://x');
    expect(readChosen(url.searchParams, 'written')).toEqual(all);
  });

  it('keeps a topic its own page, with the kind in the question', () => {
    const at = addressOf(chosen({ kind: 'audio', topic: 'other' }), 'breath');
    expect(at).toBe('/topics/breath?kind=audio');
    expect(readChosen(new URL(at, 'http://x').searchParams).kind).toBe('audio');
  });

  it('reads anything it does not know as not chosen', () => {
    expect(
      readChosen(params('who=me&len=huge&ord=popular&pick=yes&kind=podcast'))
    ).toEqual(NOTHING);
  });
});

describe('what narrows it', () => {
  it('is not the kind and not the order', () => {
    expect(narrowedBy(chosen({ kind: 'video', ord: 'az' }))).toEqual([]);
    expect(narrowedBy(chosen({ len: 'long', topic: 'breath' }))).toEqual([
      'topic',
      'len',
    ]);
  });

  it('comes off with the place and the order kept', () => {
    expect(
      widened(chosen({ kind: 'video', who: 'open', pick: true, ord: 'old' }))
    ).toEqual(chosen({ kind: 'video', ord: 'old' }));
  });

  it('shows a list as soon as anything is asked, and rows before', () => {
    expect(isList(NOTHING)).toBe(false);
    expect(isList(chosen({ topics: true }))).toBe(false);
    for (const some of [{ kind: 'video' }, { ord: 'az' }, { pick: true }])
      expect(isList(chosen(some as Partial<Chosen>))).toBe(true);
  });
});

describe('how a piece is had', () => {
  it('finds one that is sold and in a membership under both', () => {
    const both = aPiece('both', { ...WITH_PLAN, ...SOLD });
    expect(waysOf(both, FOLLOWER)).toEqual(['member', 'buy']);
    expect(waysOf(both, MEMBER)).toEqual(['open']);
  });

  it('never says a membership opens what only a price does', () => {
    const sold = aPiece('sold', SOLD);
    expect(waysOf(sold, FOLLOWER)).toEqual(['buy']);
    expect(waysOf(sold, { ...FOLLOWER, bought: ['sold'] })).toEqual(['open']);
  });
});

describe('what stays', () => {
  const pieces = [
    aPiece('film'),
    aPiece('song', { contentType: 'audio', durationSeconds: 5 * 60 }),
    aPiece('essay', {
      contentType: 'written',
      durationSeconds: 8 * 60,
      categorySlugs: ['gone'],
      featured: true,
    }),
    aPiece('sold', { ...SOLD, durationSeconds: null }),
  ];
  const left = (over: Partial<Chosen>, g = ground()) =>
    ids(pieces.filter(stays(chosen(over), g)));

  it('is everything until something is asked', () => {
    expect(left({})).toHaveLength(4);
  });

  it('is what passes all of it at once', () => {
    expect(left({ kind: 'video', who: 'open' })).toEqual(['film']);
    expect(left({ topic: 'healing', len: 'short' })).toEqual(['song']);
    expect(left({ pick: true })).toEqual(['essay']);
    expect(left({ by: 'somebody else' })).toEqual([]);
  });

  it('knows what no topic of the space holds', () => {
    expect(left({ topic: '_' })).toEqual(['essay']);
  });

  it('measures a read by a read’s lengths, and a mixed list by one', () => {
    expect(left({ len: 'short' })).toEqual(['song', 'essay']);
    expect(left({ kind: 'written', len: 'short' })).toEqual([]);
    expect(left({ kind: 'written', len: 'mid' })).toEqual(['essay']);
  });

  it('says nothing of what is open when what they hold was not read', () => {
    const unread = ground({ access: { ok: false } });
    expect(left({ who: 'buy' }, unread)).toHaveLength(4);
  });

  it('leaves one question out for its own counts', () => {
    const passes = stays(
      chosen({ kind: 'video', who: 'buy' }),
      ground(),
      'who'
    );
    expect(ids(pieces.filter(passes))).toEqual(['film', 'sold']);
  });
});

describe('the order', () => {
  const list = [
    aPiece('b', { title: 'Éarth', durationSeconds: null }),
    aPiece('a', { title: 'earth 10' }),
    aPiece('c', { title: 'Earth 9', durationSeconds: 60 }),
  ];
  it('is the newest first, and can be turned round', () => {
    expect(ids(inOrderOf(list, 'new'))).toEqual(['b', 'a', 'c']);
    expect(ids(inOrderOf(list, 'old'))).toEqual(['c', 'a', 'b']);
  });
  it('puts one with no length after every one with a length', () => {
    expect(ids(inOrderOf(list, 'short'))).toEqual(['c', 'a', 'b']);
  });
  it('goes from A to Z as a person would, accents and numbers too', () => {
    expect(ids(inOrderOf(list, 'az'))).toEqual(['b', 'c', 'a']);
  });
});

describe('a link to today’s Explore', () => {
  const people = [{ id: 'u1', username: 'luzura' }];
  it('leads to the same pieces', () => {
    expect(fromToday(params('type=video'))).toBe('/watch');
    expect(fromToday(params('category=breath&sort=title'))).toBe(
      '/explore?topic=breath&ord=az'
    );
    expect(fromToday(params('creator=luzura&featured=true'), people)).toBe(
      '/explore?by=u1&pick=1'
    );
  });
  it('drops what has no meaning here, and keeps what was chosen here', () => {
    expect(fromToday(params('sort=popular&page=3&who=open'))).toBe(
      '/explore?who=open'
    );
    expect(fromToday(params('creator=nobody'), people)).toBe('/explore');
  });
  it('is left alone when it asks nothing of the old kind', () => {
    expect(fromToday(params('who=open&topic=breath'))).toBeNull();
    expect(fromToday(params(''))).toBeNull();
  });
});
