/**
 * A press held open into its page (Codex-4mxee.10.18): which move a hold is
 * for, and how long a card's grow has left. What a press holds is in
 * `hold-of.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { SPRINGS } from '$lib/motion/springs';
import {
  growLeft,
  type InsideHeld,
  isHeldMove,
  type PieceHeld,
} from './piece-hold.svelte';

const piece = (at: number): PieceHeld => ({
  page: 'piece',
  href: '/content/morning-somatic-flow',
  kind: 'video',
  image: null,
  title: 'Morning Somatic Flow',
  back: 'Back to Watch',
  from: { top: 0, left: 0, width: 0, height: 0 },
  place: { left: 0, width: 0 },
  at,
});

const inside = (at: number): InsideHeld => ({
  page: 'inside',
  href: '/journeys/bone-deep/dashboard',
  title: 'Bone Deep',
  done: 2,
  total: 4,
  home: false,
  at,
});

describe('isHeldMove', () => {
  it('is the move to the held page, and no other', () => {
    expect(
      isHeldMove(piece(0), new URL('http://x/content/morning-somatic-flow'))
    ).toBe(true);
    expect(isHeldMove(piece(0), new URL('http://x/content/another'))).toBe(
      false
    );
    expect(
      isHeldMove(inside(0), new URL('http://x/journeys/bone-deep/dashboard'))
    ).toBe(true);
    // a redirect to its sales page is another move
    expect(isHeldMove(inside(0), new URL('http://x/journeys/bone-deep'))).toBe(
      false
    );
    expect(
      isHeldMove(null, new URL('http://x/content/morning-somatic-flow'))
    ).toBe(false);
  });
});

describe('growLeft', () => {
  it('is the rest of the travel spring from a card’s press, none under Reduce Motion', () => {
    const held = piece(1000);
    expect(growLeft(held, 1000, false)).toBe(SPRINGS.travel.duration);
    expect(growLeft(held, 1200, false)).toBe(SPRINGS.travel.duration - 200);
    expect(growLeft(held, 1000 + SPRINGS.travel.duration + 50, false)).toBe(0);
    expect(growLeft(held, 1000, true)).toBe(0);
  });

  it('is none for an inside: nothing grows, its page is drawn when read', () => {
    expect(growLeft(inside(1000), 1000, false)).toBe(0);
  });
});
