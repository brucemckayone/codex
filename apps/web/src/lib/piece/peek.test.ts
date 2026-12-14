import { describe, expect, it } from 'vitest';
import { peekHeight, peekHref, snapAfterDrag } from './peek';

const here = new URL('http://of-blood-and-bones.lvh.me:3000/watch');
const plain = {
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
};

describe('peekHref: which presses open a peek (a phone, a card, a piece)', () => {
  it('takes a card’s link to a piece on this site', () => {
    expect(peekHref('/content/ceremonial-cacao', here, plain)).toBe(
      '/content/ceremonial-cacao'
    );
    expect(
      peekHref(
        'http://of-blood-and-bones.lvh.me:3000/content/a?x=1',
        here,
        plain
      )
    ).toBe('/content/a?x=1');
  });
  it('leaves another site, another page, and a new-tab press to the browser', () => {
    expect(
      peekHref('http://other.lvh.me:3000/content/a', here, plain)
    ).toBeNull();
    expect(peekHref('/watch', here, plain)).toBeNull();
    expect(peekHref('/content/a/edit', here, plain)).toBeNull();
    expect(
      peekHref('/content/a', here, { ...plain, metaKey: true })
    ).toBeNull();
    expect(peekHref('/content/a', here, { ...plain, button: 1 })).toBeNull();
  });
});

describe('peekHeight (H: down to the end of the actions, within the phone)', () => {
  it('reaches the actions, a little past them', () => {
    expect(peekHeight(480, 844)).toBe(500);
  });
  it('is never under 42% of the screen nor over 82%', () => {
    expect(peekHeight(100, 844)).toBe(Math.round(844 * 0.42));
    expect(peekHeight(900, 844)).toBe(Math.round(844 * 0.82));
  });
});

describe('snapAfterDrag (H round 7: a pull up opens, a pull down brings it back)', () => {
  const h = 844;
  it('opens a peek pulled up, closes one pulled down, else keeps it', () => {
    expect(snapAfterDrag({ from: 'peek', dy: -80, v: 0, height: h })).toBe(
      'full'
    );
    expect(snapAfterDrag({ from: 'peek', dy: -10, v: -0.6, height: h })).toBe(
      'full'
    );
    expect(snapAfterDrag({ from: 'peek', dy: 120, v: 0, height: h })).toBe(
      'closed'
    );
    expect(snapAfterDrag({ from: 'peek', dy: 20, v: 0.1, height: h })).toBe(
      'peek'
    );
  });
  it('brings the page pulled down back to the peek; a long pull closes it', () => {
    expect(snapAfterDrag({ from: 'full', dy: 120, v: 0, height: h })).toBe(
      'peek'
    );
    expect(snapAfterDrag({ from: 'full', dy: h * 0.5, v: 0, height: h })).toBe(
      'closed'
    );
    expect(snapAfterDrag({ from: 'full', dy: 30, v: 0, height: h })).toBe(
      'full'
    );
  });
  it('closes a playing page pulled down: it plays on small', () => {
    expect(
      snapAfterDrag({ from: 'full', dy: 120, v: 0, height: h, live: true })
    ).toBe('closed');
  });
});
