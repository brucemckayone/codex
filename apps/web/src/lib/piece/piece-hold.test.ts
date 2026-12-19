/**
 * @vitest-environment jsdom
 *
 * A desktop card held open into its page (Codex-4mxee.10.18 step 2): what a
 * press holds, which move it is for, and how long the grow has left.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { SPRINGS } from '$lib/motion/springs';
import { growLeft, holdOf, isHeldMove } from './piece-hold.svelte';
import { backWord } from './piece-page';

const HERE = new URL('http://of-blood-and-bones.lvh.me/watch');
const PLAIN = {
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
};

function card(kind: string, href = '/content/morning-somatic-flow') {
  const article = document.createElement('article');
  article.dataset.kind = kind;
  const img = document.createElement('img');
  img.className = 'sc__img';
  img.src = 'http://localhost:4100/card.webp';
  const link = document.createElement('a');
  link.className = 'sc__link';
  link.href = `http://of-blood-and-bones.lvh.me${href}`;
  link.textContent = ' Morning Somatic Flow ';
  article.appendChild(img);
  article.appendChild(link);
  document.body.appendChild(article);
  return link;
}

const main = () => {
  const el = document.createElement('main');
  document.body.appendChild(el);
  return el;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('holdOf', () => {
  it('holds a plain press on a film’s, an article’s or a recording’s card: its title, picture and boxes', () => {
    const held = holdOf(card('video'), HERE, PLAIN, main(), 100);
    expect(held).toMatchObject({
      href: '/content/morning-somatic-flow',
      kind: 'video',
      title: 'Morning Somatic Flow',
      at: 100,
    });
    expect(held?.from).toEqual({ top: 0, left: 0, width: 0, height: 0 });
    // Read at the press, so it holds while the address changes under it.
    expect(held?.back).toBe(backWord('/watch'));
    expect(holdOf(card('article'), HERE, PLAIN, main(), 0)?.kind).toBe(
      'written'
    );
    // A recording is held on its player's skeleton (step 3b).
    expect(holdOf(card('audio'), HERE, PLAIN, main(), 0)?.kind).toBe('audio');
  });

  it('holds nothing for a portal, a new tab or a link elsewhere', () => {
    expect(
      holdOf(card('portal', '/journeys/bone-deep'), HERE, PLAIN, main(), 0)
    ).toBeNull();
    expect(
      holdOf(card('video'), HERE, { ...PLAIN, metaKey: true }, main(), 0)
    ).toBeNull();
    expect(holdOf(card('video'), HERE, PLAIN, null, 0)).toBeNull();
  });
});

describe('isHeldMove', () => {
  it('is the move to the held piece, and no other', () => {
    const held = holdOf(card('video'), HERE, PLAIN, main(), 0);
    expect(
      isHeldMove(held, new URL('http://x/content/morning-somatic-flow'))
    ).toBe(true);
    expect(isHeldMove(held, new URL('http://x/content/another'))).toBe(false);
    expect(
      isHeldMove(null, new URL('http://x/content/morning-somatic-flow'))
    ).toBe(false);
  });
});

describe('growLeft', () => {
  it('is the rest of the travel spring from the press, none under Reduce Motion', () => {
    const held = holdOf(card('video'), HERE, PLAIN, main(), 1000);
    if (!held) throw new Error('no hold');
    expect(growLeft(held, 1000, false)).toBe(SPRINGS.travel.duration);
    expect(growLeft(held, 1200, false)).toBe(SPRINGS.travel.duration - 200);
    expect(growLeft(held, 1000 + SPRINGS.travel.duration + 50, false)).toBe(0);
    expect(growLeft(held, 1000, true)).toBe(0);
  });
});
