import { describe, expect, it } from 'vitest';
import type { Piece } from '$lib/kinds/filters';
import * as m from '$paraglide/messages';
import { aPiece, FOLLOWER, SOLD, WITH_PLAN } from './__fixtures__/pieces';
import { type Order, waysOf } from './choose';
import { listed } from './list';

const READ = { ok: true as const, value: FOLLOWER };
const isOpen = (piece: Piece) => waysOf(piece, FOLLOWER)[0] === 'open';
const ids = (pieces: readonly Piece[]) => pieces.map(({ id }) => id);
const list = (pieces: Piece[], ord: Order = 'new') =>
  listed(pieces, ord, isOpen, READ);

/** One of the five in `../quiet`. */
const QUIET = 'limpia-energy-cleansing';

describe('a list on the page', () => {
  const shut = aPiece('shut', SOLD);
  const plan = aPiece('plan', WITH_PLAN);
  const old = aPiece('old');
  const older = aPiece('older');

  it('has what is open first, and says how the rest is had', () => {
    const { pieces, heading } = list([older, shut, plan, old]);
    expect(ids(pieces)).toEqual(['old', 'older', 'shut', 'plan']);
    expect(heading.get('old')).toBeUndefined();
    expect(heading.get('shut')).toBe('With membership, or to keep');
    expect(heading.get('plan')).toBe(heading.get('shut'));
  });

  it('says nothing is shut when what they hold was not read', () => {
    const { heading } = listed([shut], 'new', isOpen, { ok: false });
    expect(heading.size).toBe(0);
  });

  it('puts the ones with no length after the shortest, and says so', () => {
    const none = aPiece('none', { durationSeconds: null });
    const short = aPiece('short', { durationSeconds: 60 });
    const long = aPiece('long', { durationSeconds: 6000, ...SOLD });
    const { pieces, heading, allUnknown } = list([none, long, short], 'short');
    expect(ids(pieces)).toEqual(['short', 'long', 'none']);
    expect(heading.get('none')).toBe(m.drawn_explore_no_length());
    expect(allUnknown).toBe(false);
    expect(list([none], 'short')).toMatchObject({ allUnknown: true });
    expect(list([none], 'short').heading.size).toBe(0);
  });

  it.each([
    'new',
    'old',
    'az',
    'short',
  ] as const)('never begins with one of the quiet five (%s)', (ord) => {
    const quiet = aPiece('a quiet one', {
      slug: QUIET,
      durationSeconds: 1,
      publishedAt: ord === 'old' ? '2020-01-01' : '2027-01-01',
    });
    const { pieces } = list([quiet, old, older], ord);
    expect(pieces[0]?.slug).not.toBe(QUIET);
    expect(pieces).toHaveLength(3);
  });
});
