import { describe, expect, it } from 'vitest';
import { firstLine, hasArticleBody } from '../text';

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

describe('firstLine: the one line that says what a text is about', () => {
  it.each([
    ['one sentence is itself', 'Salt on the tongue.', 'Salt on the tongue.'],
    ['the first of several', 'Lie down first. Then listen.', 'Lie down first.'],
    ['a question', 'What does water know? Ask it.', 'What does water know?'],
    ['no stop at all', 'A walk by the river', 'A walk by the river'],
    ['lines and tabs are spaces', ' Lie\n\tdown   first. ', 'Lie down first.'],
    [
      'a quote keeps its close',
      '“Lie down first.” Then listen.',
      '“Lie down first.”',
    ],
    [
      'a short form ends nothing',
      'An evening with Dr. Moss. Bring salt.',
      'An evening with Dr. Moss.',
    ],
    [
      'a stop inside a word is none',
      'For 2.5 hours we sit. Then rest.',
      'For 2.5 hours we sit.',
    ],
    [
      'a number in front is no sentence',
      '1. Breathe in slowly. 2. Rest.',
      '1. Breathe in slowly.',
    ],
  ])('%s', (_what, text, line) => {
    expect(firstLine(text, 140)).toBe(line);
  });

  it.each([null, undefined, '', '  \n '])('%j has none', (text) => {
    expect(firstLine(text, 140)).toBeNull();
  });

  it('reads a stored document as its words', () => {
    const doc = JSON.stringify({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Lie down first. Then listen.' }],
        },
      ],
    });
    expect(firstLine(doc, 140)).toBe('Lie down first.');
    const empty = JSON.stringify({
      type: 'doc',
      content: [{ type: 'paragraph' }],
    });
    expect(firstLine(empty, 140)).toBeNull();
  });

  it('cuts a long one at a word, and is never longer than asked', () => {
    const text =
      'We go down to the river, slowly, and we listen to it for a long time';
    expect(firstLine(text, 25)).toBe('We go down to the river…');
    expect(firstLine(text, 26)).toBe('We go down to the river…');
    // The word that just fits is kept whole.
    expect(firstLine(text, 18)).toBe('We go down to the…');
    for (let most = 6; most <= text.length + 2; most += 1) {
      const line = firstLine(text, most) ?? '';
      expect(line.length).toBeLessThanOrEqual(most);
      expect(text.startsWith(line.replace(/…$/, ''))).toBe(true);
      // Whole words only: what follows the cut is not the rest of one.
      const next = text[line.length - 1];
      if (line.endsWith('…')) expect(next).toMatch(/[\s,]/);
    }
  });

  it('one word with no end is cut where it must be, and never half a letter', () => {
    expect(firstLine('a'.repeat(50), 10)).toBe(`${'a'.repeat(9)}…`);
    expect(firstLine('🌿'.repeat(50), 10)).toBe(`${'🌿'.repeat(4)}…`);
  });
});
