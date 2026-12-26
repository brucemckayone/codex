// @vitest-environment node
/** Which move it is, from the two routes and what the pages say. No page here. */
import { describe, expect, it } from 'vitest';
import {
  howOf,
  pairs,
  pathOf,
  placeOf,
  plain,
  wayBack,
  whichMove,
} from './which';

const end = (id: string | null) => ({
  url: new URL(`https://org.test/${id ?? ''}`),
  route: { id },
});
const HOME = '/_org/[slug]/(space)';
const PIECE = '/_org/[slug]/(space)/content/[contentSlug]';
const go = (from: string | null, to: string | null, more = {}) =>
  whichMove({ from: end(from), to: end(to), type: 'link', ...more });

describe('whichMove', () => {
  it('is ours between any two pages of the space, drawn or not yet', () => {
    const plain = { back: false, seen: false, within: false };
    expect(go(HOME, PIECE)).toEqual(plain);
    expect(go('/_org/[slug]/(space)/explore', HOME)).toEqual(plain);
  });

  it.each([
    ['the studio', '/_org/[slug]/studio'],
    ['sign in', '/(auth)/login'],
    ['the platform', '/(platform)/discover'],
    ['the studio’s previews', '/_org/[slug]/(space)/brand-preview/[page]'],
    ['a route that only begins like it', '/_org/[slug]/(space)ship'],
    ['nowhere', null],
  ])('is not ours to or from %s', (_, other) => {
    expect(go(HOME, other)).toBeNull();
    expect(go(other, HOME)).toBeNull();
  });

  it('survives an end that is missing altogether', () => {
    expect(whichMove({ from: null, to: end(HOME) })).toBeNull();
    expect(whichMove({ from: end(HOME), to: null })).toBeNull();
  });

  it('goes back only for the browser’s Back, never its Forward or a link', () => {
    expect(go(PIECE, HOME, { type: 'popstate', delta: -1 })?.back).toBe(true);
    expect(go(PIECE, HOME, { type: 'popstate', delta: -3 })?.back).toBe(true);
    expect(go(HOME, PIECE, { type: 'popstate', delta: 1 })?.back).toBe(false);
    expect(go(PIECE, HOME, { type: 'link', delta: -1 })?.back).toBe(false);
  });

  it('knows a step within one page: its address differs only in what is asked', () => {
    const inside = (query: string) => ({
      url: new URL(`https://org.test/journeys/bone-deep/dashboard${query}`),
      route: { id: '/_org/[slug]/(space)/journeys/[journeySlug]/dashboard' },
    });
    expect(
      whichMove({ from: inside('?at=home'), to: inside('?at=breath') })?.within
    ).toBe(true);
    expect(whichMove({ from: end(HOME), to: inside('') })?.within).toBe(false);
  });

  it('knows when the browser has shown the move itself', () => {
    const event = { hasUAVisualTransition: true } as unknown as Event;
    expect(go(PIECE, HOME, { type: 'popstate', delta: -1, event })?.seen).toBe(
      true
    );
    expect(go(PIECE, HOME, { type: 'popstate', delta: -1 })?.seen).toBe(false);
    expect(go(PIECE, HOME, { type: 'link', event })?.seen).toBe(false);
  });
});

describe('what travels', () => {
  it('says how in its first part, and nothing else counts', () => {
    expect(howOf('picture:piece/1')).toBe('picture');
    expect(howOf('words:topic/breath')).toBe('words');
    expect(howOf('drawing:portal/9')).toBe('drawing');
    for (const no of ['piece/1', 'picture:', 'pictures:piece/1', '', null]) {
      expect(howOf(no)).toBeNull();
    }
  });

  it('pairs what both pages have, once, by the first on either side', () => {
    const leaving = [
      { mark: 'picture:piece/1', n: 'a' },
      { mark: 'words:piece/1', n: 'b' },
      { mark: 'picture:piece/1', n: 'again' },
      { mark: 'picture:piece/2', n: 'alone' },
    ];
    const arriving = [
      { mark: 'words:piece/1', n: 'B' },
      { mark: 'picture:piece/1', n: 'A' },
      { mark: 'picture:piece/1', n: 'later' },
    ];
    expect(pairs(leaving, arriving).map(([a, b]) => a.n + b.n)).toEqual([
      'aA',
      'bB',
    ]);
  });
});

describe('the way back', () => {
  const ways = ['row one', 'row two', 'row three'];

  it('is the one that was pressed, if it is on the screen', () => {
    expect(wayBack(ways, 2, () => true)).toBe('row three');
  });

  it('is the first that is on the screen when that one is not, or is not known', () => {
    const seen = (way: string) => way !== 'row three' && way !== 'row one';
    expect(wayBack(ways, 2, seen)).toBe('row two');
    expect(wayBack(ways, undefined, seen)).toBe('row two');
    expect(wayBack(ways, 9, seen)).toBe('row two');
  });

  it('is none when none is', () => {
    expect(wayBack(ways, 0, () => false)).toBeNull();
  });
});

it('compares an address without its last slash, and words without their dress', () => {
  expect(pathOf({ pathname: '/explore/' })).toBe('/explore');
  expect(pathOf({ pathname: '/' })).toBe('/');
  expect(placeOf(new URL('https://org.test/a/?at=home'))).toBe('/a?at=home');
  expect(plain('  The long\n breath. ')).toBe(plain('the Long breath'));
  expect(plain('The long breath')).not.toBe(plain('The short breath'));
});
