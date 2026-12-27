/** What goes with a piece: near enough, open to them, and never a guess. */
import { describe, expect, it } from 'vitest';
import type { ForYouPortal } from '$lib/for-you/types';
import type { Piece } from '$lib/kinds/filters';
import { afterThis, nearThis, nextInPortal } from './beside';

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

describe('the next practice of a portal they are in', () => {
  /** Practices in two stages, by id; a `+` before one that is done. */
  const portal = (
    title: string,
    ids: string[],
    over: Partial<ForYouPortal> = {}
  ) => {
    const practices = ids.map((id, n) => ({
      n,
      contentId: id.replace('+', ''),
      slug: id === 'nameless' ? null : `${id.replace('+', '')}-slug`,
      title: `Practice ${id.replace('+', '')}`,
      contentType: 'audio',
      seconds: 600,
      state: id.startsWith('+') ? 'done' : 'later',
    }));
    return {
      title,
      courseId: `course-${title}`,
      courseSlug: title.toLowerCase(),
      open: true,
      disputeHold: null,
      path: {
        stages: [
          { practices: practices.slice(0, 2) },
          { practices: practices.slice(2) },
        ],
      },
      ...over,
    } as unknown as ForYouPortal;
  };

  it('is the one after this that is not done, over the end of a stage', () => {
    const deep = portal('Deep', ['+a', 'here', '+c', 'd']);
    expect(nextInPortal([deep], 'here')).toEqual({
      id: 'd',
      title: 'Practice d',
      kind: 'audio',
      seconds: 600,
      portal: 'Deep',
      href: '/journeys/deep/dashboard?at=d-slug',
    });
  });

  it('goes by its id where it has no name of its own in the address', () => {
    const deep = portal('Deep', ['here', 'nameless']);
    expect(nextInPortal([deep], 'here')?.href).toBe(
      '/journeys/deep/dashboard?at=nameless'
    );
  });

  it('is nothing after the last, with all that follows done, or in no portal of theirs', () => {
    expect(nextInPortal([portal('Deep', ['a', 'here'])], 'here')).toBeNull();
    expect(nextInPortal([portal('Deep', ['here', '+b'])], 'here')).toBeNull();
    expect(nextInPortal([portal('Deep', ['a', 'b'])], 'here')).toBeNull();
    expect(nextInPortal([], 'here')).toBeNull();
  });

  it('is of one that is open to them, and whose path was read', () => {
    const shut = portal('Shut', ['here', 'b'], { open: false });
    const unread = portal('Unread', ['here', 'b'], { path: null });
    const deep = portal('Deep', ['here', 'b']);
    expect(nextInPortal([shut, unread], 'here')).toBeNull();
    expect(nextInPortal([shut, unread, deep], 'here')?.portal).toBe('Deep');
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
