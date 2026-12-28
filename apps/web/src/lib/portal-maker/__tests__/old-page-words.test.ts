/** What an old page had that the maker has no place for, and what its visitors stop seeing. */
import { describe, expect, it } from 'vitest';
import {
  firstTimeOf,
  lineBeside,
  oldPartName,
  oldWordsBy,
} from '../old-page-words';

const words = (part: string, text: string, title = false) => ({
  part,
  text,
  title,
});
const OLD = {
  oldWords: [
    words('problem', 'What hurts', true),
    words('button', 'Walk in'),
    words('text', 'A letter from me'),
    words('problem', 'A second one'),
    words('gallery', 'Under a picture'),
    words('text', 'My letter', true),
  ],
};

describe('the words of an old page', () => {
  it('are all there, by the names the maker has for its parts', () => {
    expect(oldWordsBy(OLD)).toEqual([
      {
        name: 'Why someone would come',
        words: [
          { text: 'What hurts', title: true },
          { text: 'A second one', title: false },
        ],
      },
      {
        name: 'On your buttons and beside them',
        words: [{ text: 'Walk in', title: false }],
      },
      {
        name: 'Somewhere else on it',
        words: [
          { text: 'A letter from me', title: false },
          { text: 'Under a picture', title: false },
          { text: 'My letter', title: true },
        ],
      },
    ]);
    expect(oldWordsBy({ oldWords: [] })).toEqual([]);
  });

  it('never have a name that is empty', () => {
    for (const kind of ['curriculum', 'cta', 'stats', 'toString', ''])
      expect(oldPartName(kind)).not.toBe('');
  });
});

describe('what visitors stop seeing', () => {
  it('is the titles they see now, and an order that was the creator’s own', () => {
    expect(
      firstTimeOf(OLD, ['hero', 'faq', 'problem', 'pricing', 'faq'], true)
    ).toEqual({
      // No visitor sees the title over a part that no page draws.
      titles: [{ title: 'What hurts', part: 'Why someone would come' }],
      order: [
        'The opening',
        'Why someone would come',
        'Questions',
        'The way in',
      ],
    });
    expect(firstTimeOf(OLD, ['hero', 'problem', 'faq'], true).order).toBeNull();
  });

  it('is nothing where a drawn page is what they have', () => {
    expect(firstTimeOf(OLD, ['faq', 'problem'], false)).toEqual({
      titles: [],
      order: null,
    });
  });
});

describe('the line on cards and inside', () => {
  it('is said when it will be another one, as it is read', () => {
    expect(lineBeside(' Grief moves. ', 'Ten nights ')).toEqual({
      was: 'Grief moves.',
      now: 'Ten nights',
    });
    expect(lineBeside('Grief moves.', '')).toEqual({
      was: 'Grief moves.',
      now: '',
    });
  });

  it('is not said when it stays, or when there was none', () => {
    expect(lineBeside('Ten nights ', ' Ten nights')).toBeNull();
    expect(lineBeside(null, 'Ten nights')).toBeNull();
    expect(lineBeside(' ', 'Ten nights')).toBeNull();
  });
});
