/** What goes with a piece: near enough, open to them, and never a guess. */
import { describe, expect, it } from 'vitest';
import type { Piece } from '$lib/kinds/filters';
import { afterThis, nearThis } from './beside';

const piece = (
  id: string,
  categorySlugs: string[],
  over: Partial<Piece> = {}
): Piece => ({
  id,
  slug: id,
  title: id,
  contentType: 'video',
  thumbnail: null,
  durationSeconds: 600,
  publishedAt: null,
  featured: false,
  categorySlugs,
  creator: { id: 'maker', name: 'Luzura Peralta' },
  ...over,
});
const OF = { id: 'here', contentType: 'video' as const, topics: ['a', 'b'] };
const NONE: ReadonlySet<string> = new Set();
const anyone = () => true;
const ids = (pieces: Piece[]) => pieces.map(({ id }) => id);

describe('the one after it', () => {
  it('shares most with it, and the same kind goes first among equals', () => {
    const one = piece('one', ['a'], { contentType: 'audio' });
    const two = piece('two', ['a']);
    const both = piece('both', ['a', 'b'], { contentType: 'written' });
    expect(afterThis(OF, [one, two], anyone, NONE)?.id).toBe('two');
    expect(afterThis(OF, [one, two, both], anyone, NONE)?.id).toBe('both');
  });

  it('is never itself, one they finished, one shut to them, or a picture kept quiet', () => {
    const rows = [
      piece('here', ['a', 'b']),
      piece('done', ['a', 'b']),
      piece('shut', ['a', 'b']),
      piece('held', ['a', 'b']),
      piece('left', ['a']),
    ];
    const isOpen = ({ id }: Piece) => id !== 'shut';
    expect(afterThis(OF, rows, isOpen, new Set(['done']))?.id).toBe('left');
  });

  it('is nothing at all when nothing is near', () => {
    expect(afterThis(OF, [piece('far', ['z'])], anyone, NONE)).toBeNull();
    expect(
      afterThis({ ...OF, topics: [] }, [piece('one', ['a'])], anyone, NONE)
    ).toBeNull();
  });
});

describe('more like it', () => {
  it('has what is open first, and leaves out itself and the one beside', () => {
    const rows = [
      piece('here', ['a']),
      piece('shut', ['a']),
      piece('open', ['b']),
      piece('beside', ['a']),
      piece('far', ['z']),
    ];
    const isOpen = ({ id }: Piece) => id !== 'shut';
    expect(ids(nearThis(OF, rows, isOpen, 'beside'))).toEqual(['open', 'shut']);
  });

  it('puts the quiet pictures last, even when they are open', () => {
    const rows = [piece('held', ['a']), piece('shut', ['a'])];
    expect(ids(nearThis(OF, rows, ({ id }) => id === 'held', null))).toEqual([
      'shut',
      'held',
    ]);
  });

  it('holds eight', () => {
    const rows = Array.from({ length: 20 }, (_, n) => piece(`p${n}`, ['a']));
    expect(nearThis(OF, rows, anyone, null)).toHaveLength(8);
  });
});
