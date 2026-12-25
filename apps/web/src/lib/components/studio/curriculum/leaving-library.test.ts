import { describe, expect, test } from 'vitest';
import { leavingWords, titlesLeaving } from './leaving-library';

const practice = (contentId: string, leavesLibrary?: boolean) => ({
  contentId,
  title: contentId.toUpperCase(),
  leavesLibrary,
});

describe('titlesLeaving', () => {
  test('only what the server says would leave; a piece in two stages is one', () => {
    expect(
      titlesLeaving([
        { practices: [practice('a', true), practice('b', false)] },
        {
          practices: [practice('c'), practice('a', true), practice('d', true)],
        },
      ])
    ).toEqual(['A', 'D']);
  });
});

describe('leavingWords', () => {
  test.each([
    [[], ''],
    [
      ['X'],
      'Saving takes 1 piece out of your library and topics: X. It stays open in this portal.',
    ],
    [
      ['X', 'Y'],
      'Saving takes 2 pieces out of your library and topics: X and Y. They stay open in this portal.',
    ],
    [
      ['A', 'B', 'C', 'D', 'E'],
      'Saving takes 5 pieces out of your library and topics: A, B, C, D and E. They stay open in this portal.',
    ],
    [
      ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
      'Saving takes 7 pieces out of your library and topics: A, B, C, D and 3 more. They stay open in this portal.',
    ],
  ])('%j', (titles, words) => {
    expect(leavingWords(titles, true)).toBe(words);
  });

  test('nobody can join yet: it says who can still open them', () => {
    expect(leavingWords(['X', 'Y'], false)).toBe(
      'Saving takes 2 pieces out of your library and topics: X and Y. Nobody new can join this portal yet, so only your team, and anyone who already has it, can open them.'
    );
    expect(leavingWords(['X'], false)).toMatch(
      /already has it, can open it\.$/
    );
  });

  test('the server did not say: nothing is claimed about who can open them', () => {
    expect(leavingWords(['X', 'Y'], undefined)).toBe(
      'Saving takes 2 pieces out of your library and topics: X and Y.'
    );
  });
});
