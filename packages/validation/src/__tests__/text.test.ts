import { describe, expect, it } from 'vitest';
import { articleReadingSeconds, hasArticleBody, readingSeconds } from '../text';

const doc = (...content: unknown[]) => ({ type: 'doc', content });
const paragraph = (...content: unknown[]) => ({ type: 'paragraph', content });
const text = (value: string) => ({ type: 'text', text: value });

describe('hasArticleBody', () => {
  it('is false for nothing at all', () => {
    expect(hasArticleBody(null)).toBe(false);
    expect(hasArticleBody(undefined)).toBe(false);
    expect(hasArticleBody('')).toBe(false);
  });

  it('is false for an emptied editor, as a doc or serialised', () => {
    const emptied = doc({ type: 'paragraph' });
    expect(hasArticleBody(emptied)).toBe(false);
    expect(hasArticleBody(JSON.stringify(emptied))).toBe(false);
    expect(hasArticleBody(doc())).toBe(false);
  });

  it('is false for a doc of blank text', () => {
    expect(hasArticleBody(doc(paragraph(text('   ')), paragraph()))).toBe(
      false
    );
  });

  it('is true for a doc with text, however deep', () => {
    const nested = doc({
      type: 'bulletList',
      content: [{ type: 'listItem', content: [paragraph(text('One'))] }],
    });
    expect(hasArticleBody(nested)).toBe(true);
    expect(hasArticleBody(JSON.stringify(nested))).toBe(true);
  });

  it('is true for a doc holding only an image', () => {
    expect(hasArticleBody(doc({ type: 'image', attrs: { src: 'x' } }))).toBe(
      true
    );
  });

  it('reads legacy text and HTML', () => {
    expect(hasArticleBody('Plain words')).toBe(true);
    expect(hasArticleBody('<p>Words</p>')).toBe(true);
    expect(hasArticleBody('<p><img src="a.webp"></p>')).toBe(true);
    expect(hasArticleBody('<p></p>')).toBe(false);
    expect(hasArticleBody('<p>&nbsp;</p>  ')).toBe(false);
  });

  // Review (Codex-a6ofh.2.1): each of these renders blank, so none may count
  // as something to read.
  it.each([
    ['a numeric NBSP entity', '<p>&#160;</p>'],
    ['a hex NBSP entity', '<p>&#xA0;</p>'],
    ['a script', '<script>alert(1)</script>'],
    ['a style', '<style>p { color: red }</style><p></p>'],
    ['a zero-width space', '<p>\u200B</p>'],
  ])('is false for legacy HTML holding only %s', (_label, body) => {
    expect(hasArticleBody(body)).toBe(false);
  });

  it('is false for a doc whose only text is zero-width', () => {
    expect(hasArticleBody(doc(paragraph(text('\u200B\uFEFF'))))).toBe(false);
  });

  it('still reads words beside a script', () => {
    expect(hasArticleBody('<script>x</script><p>Words</p>')).toBe(true);
  });

  // A browser reads an unclosed script to the end of the document.
  it('reads words before an unclosed script, and none inside it', () => {
    expect(hasArticleBody('<p>Words</p><script>never closed')).toBe(true);
    expect(hasArticleBody('<script>words, never shown')).toBe(false);
  });

  // Review (Codex-a6ofh.2.1): the old patterns rescanned to the end from
  // every unclosed opener, quadratic (40,000 '<' took 2.3 s), and this runs
  // inside publish's row lock. 200,000 of either is linear work now.
  it.each([
    ['unclosed tag openers', '<'.repeat(200_000)],
    ['unclosed script openers', '<script '.repeat(25_000)],
    ['unclosed style openers', '<style>'.repeat(25_000)],
  ])('is linear on %s', (_label, body) => {
    const started = performance.now();
    hasArticleBody(body);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('treats a brace that is not a doc as text', () => {
    expect(hasArticleBody('{ not json')).toBe(true);
    expect(hasArticleBody('{"type":"note"}')).toBe(true);
  });
});

/**
 * An article's reading time (Codex-4mxee.5): 250 words a minute, at least a
 * minute once anything is written. The reader writes it as the length of
 * what it has read, and a catalogue row carries it, so a card says "9 min
 * read" by the one rule.
 */
describe('readingSeconds', () => {
  it('reads 250 words a minute', () => {
    expect(readingSeconds(Array(2250).fill('word').join(' '))).toBe(540);
  });

  it('is at least a minute once anything is written, and none for nothing', () => {
    expect(readingSeconds('a few words')).toBe(60);
    expect(readingSeconds('   ')).toBe(0);
  });
});

describe('articleReadingSeconds', () => {
  const words = (count: number) => Array(count).fill('word').join(' ');

  it('reads the stored doc, every paragraph', () => {
    const body = doc(
      paragraph(text(words(1000))),
      paragraph(text(words(1250)))
    );
    expect(
      articleReadingSeconds({ contentBody: null, contentBodyJson: body })
    ).toBe(540);
  });

  it('reads legacy text when there is no doc', () => {
    expect(
      articleReadingSeconds({ contentBody: words(500), contentBodyJson: null })
    ).toBe(120);
  });

  it('is none for no body', () => {
    expect(
      articleReadingSeconds({ contentBody: null, contentBodyJson: null })
    ).toBe(0);
  });
});
