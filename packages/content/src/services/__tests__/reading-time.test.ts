/**
 * An article's reading time on the public list (Codex-4mxee.5): read from the
 * body the list already holds, by the reader's rule (`@codex/constants`
 * READING_WORDS_PER_MINUTE, READING_MIN_SECONDS). Not DB-backed.
 */
import { describe, expect, it } from 'vitest';
import { articleReadingSeconds } from '../reading-time';

const words = (count: number) => Array(count).fill('word').join(' ');
const doc = (...paragraphs: string[]) => ({
  type: 'doc',
  content: paragraphs.map((text) => ({
    type: 'paragraph',
    content: [{ type: 'text', text }],
  })),
});

describe('articleReadingSeconds', () => {
  it('reads the stored doc at 250 words a minute, every paragraph', () => {
    expect(
      articleReadingSeconds({
        contentBody: null,
        contentBodyJson: doc(words(1000), words(1250)),
      })
    ).toBe(540);
  });

  it('reads legacy text or HTML when there is no doc, its tags left out', () => {
    expect(
      articleReadingSeconds({ contentBody: words(500), contentBodyJson: null })
    ).toBe(120);
    expect(
      articleReadingSeconds({
        contentBody: `<p>${words(250)}</p><p>${words(250)}</p>`,
        contentBodyJson: null,
      })
    ).toBe(120);
  });

  it('is at least a minute once anything is written', () => {
    expect(
      articleReadingSeconds({
        contentBody: null,
        contentBodyJson: doc('a few'),
      })
    ).toBe(60);
  });

  it('is null with nothing written', () => {
    expect(
      articleReadingSeconds({ contentBody: null, contentBodyJson: null })
    ).toBeNull();
    expect(
      articleReadingSeconds({ contentBody: null, contentBodyJson: doc('') })
    ).toBeNull();
  });
});
