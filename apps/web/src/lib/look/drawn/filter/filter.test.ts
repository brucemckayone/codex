/**
 * The filter's own rules, with no page round them: which choices show first,
 * how words find, how far down a list somebody is, and the address the words
 * are kept in.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ afterNavigate: vi.fn(), goto: vi.fn() }));
vi.mock('$app/state', () => ({
  page: { url: new URL('http://of-blood-and-bones.lvh.me:3000/library') },
}));

import { type Choice, fullest } from './filter.svelte';
import { found, wordsIn } from './find';
import { shownOf, showUpTo, stretchesOf } from './long-list.svelte';
import { withWords } from './typed.svelte';

const choice = (key: string, count: number, on = false): Choice => ({
  key,
  label: key,
  href: `?${key}`,
  on,
  count,
});
const keys = (list: readonly Choice[]) => list.map((c) => c.key).join('');

describe('the choices that show at first', () => {
  it('are the fullest, in the order they came in', () => {
    const list = [
      choice('a', 1),
      choice('b', 9),
      choice('c', 2),
      choice('d', 5),
    ];
    expect(keys(fullest(list, 2))).toBe('bd');
  });
  it('keep one that is on, however few it leaves', () => {
    const list = [
      choice('a', 0, true),
      choice('b', 9),
      choice('c', 2),
      choice('d', 5),
    ];
    expect(keys(fullest(list, 2))).toBe('abd');
  });
  it('are all of them where only one would be left out', () => {
    const list = [choice('a', 1), choice('b', 9), choice('c', 2)];
    expect(keys(fullest(list, 2))).toBe('abc');
  });
});

describe('finding by words', () => {
  it('looks at the beginning of words, whatever their accents and case', () => {
    expect(wordsIn('Morán’s  Bone-Deep')).toEqual([
      'moran',
      's',
      'bone',
      'deep',
    ]);
    expect(found(wordsIn('mor'), ['Luz Morán'])).toBe(true);
    expect(found(wordsIn('ran'), ['Luz Morán'])).toBe(false);
  });
  it('needs every word, each in any of the texts', () => {
    expect(found(wordsIn('cacao cer'), ['Ceremonial Cacao', null])).toBe(true);
    expect(found(wordsIn('cacao ritual'), ['Ceremonial Cacao', 'Ritual'])).toBe(
      true
    );
    expect(found(wordsIn('cacao sound'), ['Ceremonial Cacao', 'Ritual'])).toBe(
      false
    );
  });
  it('finds everything with nothing typed', () => {
    expect(found(wordsIn('  '), ['Anything'])).toBe(true);
  });
});

describe('a long list', () => {
  it('shows the first few, and all of one that is hardly longer', () => {
    expect(shownOf('x', 100, 24)).toBe(24);
    expect(shownOf('x', 26, 24)).toBe(26);
    expect(shownOf('x', 27, 24)).toBe(24);
  });
  it('remembers how far they went, for that list alone', () => {
    showUpTo('far', 48);
    expect(shownOf('far', 100, 24)).toBe(48);
    expect(shownOf('far', 30, 24)).toBe(30);
    expect(shownOf('near', 100, 24)).toBe(24);
  });
  it('says a heading once over all that follow each other', () => {
    const list = stretchesOf([1, 2, 9, 3], (n) => (n > 5 ? 'large' : 'small'));
    expect(list).toEqual([
      { heading: 'small', items: [1, 2] },
      { heading: 'large', items: [9] },
      { heading: 'small', items: [3] },
    ]);
  });
});

describe('the words in the address', () => {
  const at = (search: string) => new URL(`http://x.test/library${search}`);
  it('go in beside what is there, and come out whole', () => {
    expect(withWords(at('?part=saved'), ' bone deep ')).toBe(
      '/library?part=saved&q=bone+deep'
    );
    expect(withWords(at('?part=saved&q=bone'), '  ')).toBe(
      '/library?part=saved'
    );
    expect(withWords(at('?q=bone'), '')).toBe('/library');
  });
});
