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
    expect(leavingWords(titles, true, false)).toBe(words);
  });

  test('nobody can join yet: it says who can still open them', () => {
    expect(leavingWords(['X', 'Y'], false, false)).toBe(
      'Saving takes 2 pieces out of your library and topics: X and Y. Nobody new can join this portal yet, so only your team, and anyone who already has it, can open them.'
    );
    expect(leavingWords(['X'], false, undefined)).toMatch(
      /already has it, can open it\.$/
    );
  });

  test('the server did not say: nothing is claimed about who can open them', () => {
    for (const [joinable, draft] of [
      [undefined, undefined],
      [undefined, false],
      // It has a price, but whether it is still a draft was not read.
      [true, undefined],
    ]) {
      expect(leavingWords(['X', 'Y'], joinable, draft)).toBe(
        'Saving takes 2 pieces out of your library and topics: X and Y.'
      );
    }
  });

  test('still a draft: never that they stay open, whatever it costs, and how to wait', () => {
    for (const joinable of [true, false, undefined]) {
      expect(leavingWords(['X', 'Y'], joinable, true)).toBe(
        'Saving takes 2 pieces out of your library and topics: X and Y. Until you publish this portal, only your team, and anyone who already has it, can open them. Add them last to keep them in your library until then.'
      );
    }
    expect(leavingWords(['X'], true, true)).toMatch(
      /can open it\. Add it last to keep it in your library until then\.$/
    );
    expect(leavingWords([], true, true)).toBe('');
  });
});
