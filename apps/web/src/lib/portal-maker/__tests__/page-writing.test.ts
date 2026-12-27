/**
 * The words of a portal by the marks a page gives them: that each leads to its
 * own place in the document, whatever is empty before it, and what the page is
 * told of it.
 */
import type { PortalDoc } from '@codex/shared-types';
import { afterEach, describe, expect, it } from 'vitest';
import { blankPortal } from '../blank';
import { LIMIT } from '../limits';
import {
  asking,
  partOfWord,
  piecesOf,
  wordsOn,
  wordUnder,
  writeWord,
} from '../page-writing';
import { freshStage } from '../path';

/** Of each list, one that is empty first and one in the middle. */
function full(): PortalDoc {
  const doc = blankPortal('Ash');
  doc.line = 'A line';
  doc.forYou = 'Large\nand small';
  doc.needs = 'A candle';
  doc.guide = { name: 'Luz', role: 'Guide', words: 'Come in', picture: null };
  doc.after = ['', 'You sleep', '', 'You rest'];
  doc.voices = [
    { text: '', by: '' },
    { text: 'It held me', by: 'Ada' },
    { text: '', by: '' },
    { text: 'I slept', by: 'Bo' },
  ];
  doc.faq = [
    { question: '', answer: '' },
    { question: 'How long?', answer: 'A year' },
    { question: '', answer: '' },
    { question: 'Alone?', answer: 'No' },
  ];
  doc.stages = [freshStage('Salt'), freshStage('Fire')];
  return doc;
}

describe('a mark', () => {
  it.each(
    Object.keys(wordsOn(full()))
  )('%s leads to one text, and to no other', (key) => {
    const doc = full();
    const before = wordsOn(doc);
    writeWord(doc, key, 'New words');
    const now = wordsOn(doc);
    expect(now[key]?.text).toBe('New words');
    for (const other of Object.keys(before))
      if (other !== key) expect(now[other]).toEqual(before[other]);
  });

  it('counts the empty ones, as the document does', () => {
    const doc = full();
    writeWord(doc, 'after.3', 'You laugh');
    writeWord(doc, 'voices.3.by', 'Cy');
    writeWord(doc, 'faq.3.answer', 'Never');
    writeWord(doc, 'stages.1.gloss', 'It burns');
    expect(doc.after).toEqual(['', 'You sleep', '', 'You laugh']);
    expect(doc.voices[3]).toEqual({ text: 'I slept', by: 'Cy' });
    expect(doc.faq[3]).toEqual({ question: 'Alone?', answer: 'Never' });
    expect(doc.stages[1]).toMatchObject({ name: 'Fire', gloss: 'It burns' });
  });

  it('of something that is gone, or that is no word, writes nothing', () => {
    const doc = full();
    for (const key of [
      'after.4',
      'voices.9.text',
      'faq.x.answer',
      'faq.-1.answer',
      'after.-1',
      'after',
      'faq.question',
      'after.1.5',
      'price.once',
      'ours.0',
      'toString',
      '',
    ])
      writeWord(doc, key, 'New words');
    expect(doc).toEqual(expect.objectContaining(full0(doc)));
  });
  /** The same, but for the ids its stages were given. */
  const full0 = (doc: PortalDoc) => ({
    ...full(),
    stages: full().stages.map((stage, i) => ({
      ...stage,
      id: doc.stages[i]?.id,
    })),
  });
});

it('each is written in one part, wherever a page says it', () => {
  const parts = Object.keys(wordsOn(full())).map((key) => [
    key.replace(/\.\d.*/, ''),
    partOfWord(key),
  ]);
  expect(Object.fromEntries(parts)).toEqual({
    title: 'start',
    line: 'start',
    forYou: 'why',
    needs: 'why',
    'guide.name': 'guide',
    'guide.role': 'guide',
    'guide.words': 'guide',
    after: 'after',
    voices: 'voices',
    faq: 'faq',
    stages: 'stage-2',
  });
});

describe('what the page is told', () => {
  it('is each text with its name, its question, its room, and whether it has lines', () => {
    const words = wordsOn(full());
    expect(words['faq.1.answer']).toEqual({
      text: 'A year',
      label: 'What you tell them',
      ask: 'What you tell them',
      limit: LIMIT.answer,
      lines: true,
    });
    expect(words.title).toMatchObject({ text: 'Ash', lines: false });
    expect(words['stages.1.name']?.label).toContain('II');
    expect(Object.values(words).every(({ label, ask }) => label && ask)).toBe(
      true
    );
  });
});

describe('a text that was emptied', () => {
  it('leaves its question on the page, and nothing in the document', () => {
    const doc = full();
    doc.faq[1] = { question: ' ', answer: 'A year' };
    const page = asking(doc, 'faq.1.question');
    expect(page.faq[1]).toEqual({
      question: 'A question people ask',
      answer: 'A year',
    });
    expect(page.faq).toHaveLength(4);
    expect(doc.faq[1]?.question).toBe(' ');
  });

  it('is all it touches: with words in it the page has the document itself', () => {
    const doc = full();
    expect(asking(doc, 'faq.1.question')).toBe(doc);
    expect(asking(doc, 'faq.40.question')).toBe(doc);
  });
});

describe('on the page', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });
  const words = wordsOn(full());
  const under = (on: string) =>
    wordUnder(document.querySelector(on) as Element, words);

  it('a press is on the text it is in, and on none in what is ours', () => {
    document.body.innerHTML = `<h1><span id="name">Ash</span></h1>
      <p data-word="faq.1.question"><b id="in">How</b></p>
      <p id="ours">Questions</p><h1 id="second">Again</h1>
      <p id="gone" data-word="faq.9.question">Old</p>`;
    expect(under('#name')).toBe('title');
    expect(under('#in')).toBe('faq.1.question');
    expect(under('#ours')).toBeNull();
    expect(under('#second')).toBeNull();
    expect(under('#gone')).toBeNull();
  });

  it('a press on the second of its two inks is on the text', () => {
    document.body.innerHTML = `<p class="two"><span data-word="line">A line</span><i id="ink" aria-hidden="true">A line</i></p>
      <div class="two"><h1>Ash</h1><i id="name-ink">Ash</i></div><p class="two"><i id="bare">Ours</i></p><p data-word="faq.-1.answer" id="lost">x</p>`;
    expect(under('#ink')).toBe('line');
    expect(under('#name-ink')).toBe('title');
    expect(under('#bare')).toBeNull();
    expect(under('#lost')).toBeNull();
  });

  it('a text in pieces is all of them in order, without one that is folded away', () => {
    document.body.innerHTML = `<h1>Ash</h1><p data-word="forYou">Large</p>
      <p data-word="forYou" id="folded">x</p><p data-word="forYou">small</p>`;
    for (const el of document.querySelectorAll('h1, p'))
      el.getClientRects = () => (el.id ? [] : [{}]) as never;
    const said = (key: string) =>
      piecesOf(document, key).map((el) => el.textContent);
    expect(said('forYou')).toEqual(['Large', 'small']);
    expect(said('title')).toEqual(['Ash']);
    expect(said('needs')).toEqual([]);
  });
});
