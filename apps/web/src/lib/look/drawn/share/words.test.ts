/** What the drawer says: of the thing itself, and as to a stranger. */
import { describe, expect, it } from 'vitest';
import type { Shared } from './shared';
import { howForThem, lineOf } from './words';

const COMMON = {
  title: 'Womb Meditation',
  about: null,
  url: 'https://marrow.test/content/womb-meditation',
  space: 'MARROW',
  picture: null,
};
const piece = (
  over: Partial<Extract<Shared, { piece: unknown }>['piece']> = {},
  kind: 'video' | 'audio' | 'written' = 'video'
): Shared => ({ ...COMMON, kind, piece: { id: 'p', ...over } });
const portal = (
  priceCents: number | null,
  includedInTierIds: string[]
): Shared => ({
  ...COMMON,
  kind: 'portal',
  portal: { pageId: 'g', courseId: 'c', priceCents, includedInTierIds },
});

describe('how the other person would get it', () => {
  it('a read that is free is anybody’s, a film that is free takes joining', () => {
    expect(howForThem(piece({}, 'written'))).toBe('Anybody can open it.');
    expect(howForThem(piece({}, 'video'))).toBe(
      'Anybody can open its page. The film is free once they join.'
    );
  });

  it('for followers, it is free once they join', () => {
    expect(howForThem(piece({ isFollowerGated: true }, 'audio'))).toBe(
      'Anybody can open its page. The recording is free once they join.'
    );
  });

  it('what comes with membership does, though the one who shares it is a member', () => {
    // Nothing here says who shares: there is nowhere to put it.
    const words = howForThem(
      piece({ isTierGated: true, includedInTierIds: ['soul'] })
    );
    expect(words).toBe(
      'Anybody can open its page. The film comes with membership.'
    );
  });

  it('a price is said, and both ways where there are two', () => {
    const priced = { isPurchasable: true, priceCents: 1299 };
    expect(howForThem(piece(priced))).toBe(
      'Anybody can open its page. The film is £12.99 to keep.'
    );
    expect(
      howForThem(
        piece({ ...priced, isTierGated: true, includedInTierIds: ['soul'] })
      )
    ).toBe(
      'Anybody can open its page. The film comes with membership, or is £12.99 to keep.'
    );
  });

  it('one that no plan has, one for the team and one in a portal promise nothing else', () => {
    expect(
      howForThem(piece({ isTierGated: true, includedInTierIds: [] }))
    ).toBe('Anybody can open its page.');
    expect(howForThem(piece({ isTeamOnly: true }))).toBe(
      'Anybody can open its page. The film is only for the people who make this space.'
    );
    expect(howForThem(piece({ courseOnly: true }, 'audio'))).toBe(
      'Anybody can open its page. The recording comes with a portal.'
    );
  });

  it('a portal, by its price and its plans, and only its page where they are not known', () => {
    expect(howForThem(portal(6900, ['soul']))).toBe(
      'Anybody can open its page. The portal comes with membership, or is £69 to keep.'
    );
    expect(howForThem(portal(null, ['soul']))).toBe(
      'Anybody can open its page. The portal comes with membership.'
    );
    expect(howForThem({ ...COMMON, kind: 'portal', portal: null })).toBe(
      'Anybody can open its page.'
    );
  });

  it('a topic is anybody’s, and how much is in it is said', () => {
    const topic = (pieces: number): Shared => ({
      ...COMMON,
      kind: 'topic',
      pieces,
    });
    expect(howForThem(topic(9))).toBe(
      'Anybody can open it and look at all nine.'
    );
    expect(howForThem(topic(1))).toBe('Anybody can open it.');
    expect(howForThem(topic(0))).toBe('Anybody can open it.');
  });
});

describe('the line on the card', () => {
  it('is the first sentence', () => {
    expect(lineOf('Lie down. Then breathe.')).toBe('Lie down.');
    expect(lineOf('It is 3.5 km.\n\nGo.')).toBe('It is 3.5 km.');
    expect(lineOf('No full stop')).toBe('No full stop');
  });
  it('a long one is cut at a word', () => {
    const line = lineOf(`${'a slow walk '.repeat(20)}home.`) ?? '';
    expect(line.length).toBeLessThanOrEqual(120);
    expect(line).toMatch(/(slow|walk|a)…$/);
  });
  it('is not there when nothing is said of it', () => {
    expect(lineOf(null)).toBeNull();
    expect(lineOf('  \n ')).toBeNull();
  });
});
