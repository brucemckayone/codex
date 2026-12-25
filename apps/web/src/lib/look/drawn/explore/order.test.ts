import { describe, expect, it } from 'vitest';
import type { Piece } from '$lib/kinds/filters';
import { aPiece, aTopic } from './__fixtures__/pieces';
import {
  BEEN_NOWHERE,
  type Been,
  followed,
  inOrder,
  leading,
  nearTo,
  rowsOf,
  waysIn,
} from './order';

const ids = (list: readonly { id: string }[]) => list.map((x) => x.id);
const isOpen = (piece: Piece) => piece.isFree === true;
const been = (
  begun: Record<string, number>,
  finished: string[] = []
): Been => ({
  begun: new Map(Object.entries(begun)),
  finished: new Set(finished),
});

describe('a stream', () => {
  const pieces = [
    aPiece('film 1'),
    aPiece('film 2'),
    aPiece('essay 1', { contentType: 'written' }),
    aPiece('song', { contentType: 'audio', featured: true }),
    aPiece('essay 2', { contentType: 'written' }),
    aPiece('shut', { isFree: false }),
    aPiece('q', { slug: 'held' }),
  ];

  it('goes from something to do to something to read, the picks first, the quiet last', () => {
    expect(ids(inOrder(pieces, isOpen, BEEN_NOWHERE).ahead)).toEqual([
      'song',
      'essay 1',
      'film 1',
      'essay 2',
      'film 2',
      'q',
    ]);
  });

  it('has each piece once: behind, here, ahead or shut', () => {
    const o = inOrder(
      pieces,
      isOpen,
      been({ q: 0.5, 'film 2': 0.2, 'film 1': 0.9 }, ['essay 2', 'film 1'])
    );
    expect(ids(o.behind)).toEqual(['essay 2', 'film 1']);
    // Begun and finished since: it is behind them.
    expect(ids(o.here)).toEqual(['film 2', 'q']);
    expect(ids(o.shut)).toEqual(['shut']);
    const all = [...o.behind, ...o.here, ...o.ahead, ...o.shut];
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(pieces.length);
  });

  it('keeps one they began and can no longer open among the shut', () => {
    const o = inOrder(pieces, isOpen, been({ shut: 0.4 }));
    expect(o.here).toEqual([]);
    expect(ids(o.shut)).toEqual(['shut']);
  });

  it('is followed as far as they have been through it', () => {
    const two = pieces.slice(0, 2);
    expect(followed(two, been({ 'film 1': 0.5 }, ['film 2']))).toBe(0.75);
    expect(followed([], BEEN_NOWHERE)).toBe(0);
  });
});

describe('the topics', () => {
  const eight = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const pieces = eight.flatMap((slug, i) =>
    Array.from({ length: i + 1 }, (_, n) =>
      aPiece(`${slug}${n}`, { categorySlugs: [slug] })
    )
  );
  const ways = waysIn(
    eight.map((slug) => aTopic(slug)),
    pieces
  );

  it('say their few words large, and their name after', () => {
    const [mend, plain] = waysIn(
      [aTopic('healing', { leadIn: ' To mend ' }), aTopic('breath')],
      [aPiece('x', { categorySlugs: ['healing', 'breath'] })]
    );
    expect([mend?.head, mend?.name]).toEqual(['To mend', 'Healing']);
    expect([plain?.head, plain?.name]).toEqual(['Breath', null]);
  });

  it('are left out when they hold nothing', () => {
    expect(waysIn([aTopic('empty')], pieces)).toEqual([]);
  });

  it('have six streams: the ones they have been in, then the largest, in the curator’s order', () => {
    expect(leading(ways, BEEN_NOWHERE).map((w) => w.slug)).toEqual([
      'c',
      'd',
      'e',
      'f',
      'g',
      'h',
    ]);
    expect(leading(ways, been({ b0: 0.1 }, ['a0'])).map((w) => w.slug)).toEqual(
      ['a', 'b', 'e', 'f', 'g', 'h']
    );
    expect(leading(ways.slice(0, 6), BEEN_NOWHERE)).toHaveLength(6);
  });

  it('are near one another when they share pieces', () => {
    const many = waysIn(
      [...'abcdefghijk'].map((slug) => aTopic(slug)),
      [...'abcdefghijk'].map((slug) =>
        aPiece(`only ${slug}`, {
          categorySlugs: slug === 'k' ? ['k', 'a'] : [slug],
        })
      )
    );
    const near = nearTo(many, 'a').map((w) => w.slug);
    expect(near).toHaveLength(6);
    expect(near[0]).toBe('k');
    expect(near).not.toContain('a');
    expect(nearTo(ways, 'a')).toHaveLength(7);
  });
});

describe('Explore’s rows', () => {
  const pieces = [
    aPiece('sold', { isFree: false }),
    ...Array.from({ length: 12 }, (_, i) =>
      aPiece(`p${i}`, { categorySlugs: i < 10 ? ['one', 'two'] : ['gone'] })
    ),
    aPiece('q', { slug: 'held', categorySlugs: ['one'] }),
  ];
  const ways = waysIn([aTopic('one'), aTopic('two')], pieces);
  const rows = (b = BEEN_NOWHERE) => rowsOf(pieces, ways, isOpen, b);

  it('begin with what is open to them, however new the rest is', () => {
    expect(ids(rows().fresh)[0]).toBe('p0');
    expect(ids(rows().fresh)).not.toContain('sold');
  });

  it('show first what no row above has shown', () => {
    const [one, two] = rows().topics;
    const seen = new Set(ids(rows().fresh).slice(0, 4));
    expect(
      ids(one?.pieces ?? [])
        .slice(0, 4)
        .some((id) => seen.has(id))
    ).toBe(false);
    for (const id of ids(one?.pieces ?? []).slice(0, 4)) seen.add(id);
    expect(
      ids(two?.pieces ?? [])
        .slice(0, 2)
        .some((id) => seen.has(id))
    ).toBe(false);
  });

  it('put the topic they follow most first, with no more than three half done', () => {
    const b = been({ p0: 0.5, p1: 0.5, p2: 0.5, p3: 0.5 });
    const only = waysIn(
      [aTopic('three'), aTopic('one')],
      pieces.concat(aPiece('t', { categorySlugs: ['three'] }))
    );
    const [first] = rowsOf(pieces, only, isOpen, b).topics;
    expect(first?.way.slug).toBe('one');
    expect(
      ids(first?.pieces ?? [])
        .slice(0, 4)
        .filter((id) => b.begun.has(id))
    ).toHaveLength(3);
  });

  it('never begin with a quiet picture, and lose nothing no topic holds', () => {
    for (const { pieces: row } of rows().topics)
      expect(row[0]?.id).not.toBe('q');
    // Newer than both, and not open to them: after them.
    expect(ids(rows().loose)).toEqual(['p10', 'p11', 'sold']);
  });
});
