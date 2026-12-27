// @vitest-environment node
/** Who draws the moves of a space: the look while its frame stands, then nobody. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type OwnMoves, ownMoves, takeMoves } from './own-moves';

const draws = (): OwnMoves => vi.fn(() => ({}));

describe('own moves', () => {
  const back: (() => void)[] = [];
  const take = (draw: OwnMoves) => {
    const hand = takeMoves(draw);
    back.push(hand);
    return hand;
  };
  afterEach(() => {
    for (const hand of back.splice(0)) hand();
  });

  it('are nobody’s until a look takes them', () => {
    expect(ownMoves()).toBeNull();
  });

  it('are the look’s until it hands them back', () => {
    const mine = draws();
    const hand = take(mine);
    expect(ownMoves()).toBe(mine);
    hand();
    expect(ownMoves()).toBeNull();
  });

  it('stay with the next look when the one before it hands back late', () => {
    const first = take(draws());
    const second = draws();
    take(second);
    first();
    expect(ownMoves()).toBe(second);
  });
});
