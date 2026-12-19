/**
 * @vitest-environment jsdom
 *
 * What a press holds (Codex-4mxee.10.18): a desktop's film or article card
 * (step 2), and a link into one of your portals' insides (step 3).
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { SidebarPortal } from '$lib/components/layout/SidebarRail/sidebar-lists';
import { holdOf, insideHoldOf, pieceHoldOf, salesHoldOf } from './hold-of';
import { backWord } from './piece-page';

const ORIGIN = 'http://of-blood-and-bones.lvh.me';
const HERE = new URL(`${ORIGIN}/watch`);
const PLAIN = {
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
};

function card(
  kind: string,
  href = '/content/morning-somatic-flow',
  cls = 'sc__link'
) {
  const article = document.createElement('article');
  article.dataset.kind = kind;
  const img = document.createElement('img');
  img.className = 'sc__img';
  img.src = 'http://localhost:4100/card.webp';
  const link = document.createElement('a');
  link.className = cls;
  link.href = `${ORIGIN}${href}`;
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

function row(href: string) {
  const link = document.createElement('a');
  link.className = 'rail-portal';
  link.href = href.startsWith('http') ? href : `${ORIGIN}${href}`;
  document.body.appendChild(link);
  return link;
}

const portal = (over: Partial<SidebarPortal> = {}): SidebarPortal => ({
  id: 'p1',
  slug: 'bone-deep',
  title: 'Bone Deep',
  coverImageUrl: null,
  percent: 50,
  howFar: '2 of 4 practices',
  done: 2,
  total: 4,
  ...over,
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('pieceHoldOf', () => {
  it('holds a plain press on a film’s or an article’s card: its title, picture and boxes', () => {
    const held = pieceHoldOf(card('video'), HERE, PLAIN, main(), 100);
    expect(held).toMatchObject({
      page: 'piece',
      href: '/content/morning-somatic-flow',
      kind: 'video',
      title: 'Morning Somatic Flow',
      at: 100,
    });
    expect(held?.from).toEqual({ top: 0, left: 0, width: 0, height: 0 });
    // Read at the press, so it holds while the address changes under it.
    expect(held?.back).toBe(backWord('/watch'));
    expect(pieceHoldOf(card('article'), HERE, PLAIN, main(), 0)?.kind).toBe(
      'written'
    );
  });

  it('holds nothing for a recording, a portal, a new tab, another link on the card or a link elsewhere', () => {
    expect(pieceHoldOf(card('audio'), HERE, PLAIN, main(), 0)).toBeNull();
    expect(
      pieceHoldOf(card('portal', '/journeys/bone-deep'), HERE, PLAIN, main(), 0)
    ).toBeNull();
    expect(
      pieceHoldOf(card('video'), HERE, { ...PLAIN, metaKey: true }, main(), 0)
    ).toBeNull();
    expect(
      pieceHoldOf(
        card('video', '/content/morning-somatic-flow', 'sc__by'),
        HERE,
        PLAIN,
        main(),
        0
      )
    ).toBeNull();
    expect(pieceHoldOf(card('video'), HERE, PLAIN, null, 0)).toBeNull();
  });
});

describe('insideHoldOf', () => {
  it('holds a plain press into one of your portals’ insides: its name and how far, from your portals', () => {
    const held = insideHoldOf(
      row('/journeys/bone-deep/dashboard'),
      HERE,
      PLAIN,
      [portal()],
      7
    );
    expect(held).toEqual({
      page: 'inside',
      href: '/journeys/bone-deep/dashboard',
      title: 'Bone Deep',
      done: 2,
      total: 4,
      // partway, it may open at a practice the press knows nothing of
      home: false,
      at: 7,
    });
  });

  it('draws the home’s head only where the inside surely opens there: finished, or at=home', () => {
    const finished = [portal({ done: 4, total: 4 })];
    expect(
      insideHoldOf(
        row('/journeys/bone-deep/dashboard'),
        HERE,
        PLAIN,
        finished,
        0
      )?.home
    ).toBe(true);
    expect(
      insideHoldOf(
        row('/journeys/bone-deep/dashboard?at=home'),
        HERE,
        PLAIN,
        [portal()],
        0
      )
    ).toMatchObject({
      href: '/journeys/bone-deep/dashboard?at=home',
      home: true,
    });
    expect(
      insideHoldOf(
        row('/journeys/bone-deep/dashboard?at=closing-the-bones'),
        HERE,
        PLAIN,
        finished,
        0
      )?.home
    ).toBe(false);
    // nothing done yet: it may open partway through the first practice (landOf)
    expect(
      insideHoldOf(
        row('/journeys/bone-deep/dashboard'),
        HERE,
        PLAIN,
        [portal({ done: 0 })],
        0
      )?.home
    ).toBe(false);
  });

  it('holds nothing for a portal not yours, its sales page, a new tab, another site or the inside you are in', () => {
    const yours = [portal()];
    expect(
      insideHoldOf(
        row('/journeys/tending-the-grief/dashboard'),
        HERE,
        PLAIN,
        yours,
        0
      )
    ).toBeNull();
    expect(
      insideHoldOf(row('/journeys/bone-deep'), HERE, PLAIN, yours, 0)
    ).toBeNull();
    expect(
      insideHoldOf(
        row('/journeys/bone-deep/dashboard'),
        HERE,
        { ...PLAIN, ctrlKey: true },
        yours,
        0
      )
    ).toBeNull();
    expect(
      insideHoldOf(
        row('http://elsewhere.lvh.me/journeys/bone-deep/dashboard'),
        HERE,
        PLAIN,
        yours,
        0
      )
    ).toBeNull();
    const there = new URL(`${ORIGIN}/journeys/bone-deep/dashboard?at=home`);
    expect(
      insideHoldOf(
        row('/journeys/bone-deep/dashboard?at=closing-the-bones'),
        there,
        PLAIN,
        yours,
        0
      )
    ).toBeNull();
    expect(
      insideHoldOf(row('/journeys/bone-deep/dashboard'), HERE, PLAIN, [], 0)
    ).toBeNull();
  });
});

describe('salesHoldOf', () => {
  it('holds a plain press to a portal’s sales page: nothing about the portal, only where it goes', () => {
    expect(
      salesHoldOf(row('/journeys/tending-the-grief'), HERE, PLAIN, 9)
    ).toEqual({
      page: 'sales',
      href: '/journeys/tending-the-grief',
      at: 9,
    });
  });

  it('holds nothing for its inside, its checkout, a new tab, another site or the sales page you are on', () => {
    expect(
      salesHoldOf(row('/journeys/tending-the-grief/dashboard'), HERE, PLAIN, 0)
    ).toBeNull();
    expect(
      salesHoldOf(row('/journeys/tending-the-grief/checkout'), HERE, PLAIN, 0)
    ).toBeNull();
    expect(
      salesHoldOf(
        row('/journeys/tending-the-grief'),
        HERE,
        { ...PLAIN, shiftKey: true },
        0
      )
    ).toBeNull();
    expect(
      salesHoldOf(
        row('http://elsewhere.lvh.me/journeys/tending-the-grief'),
        HERE,
        PLAIN,
        0
      )
    ).toBeNull();
    const there = new URL(`${ORIGIN}/journeys/tending-the-grief`);
    expect(
      salesHoldOf(row('/journeys/tending-the-grief'), there, PLAIN, 0)
    ).toBeNull();
  });
});

describe('holdOf', () => {
  it('holds a sales page at every width, and your own inside as its inside', () => {
    const on = (wide: boolean) => ({
      place: main(),
      wide,
      portals: [portal()],
      now: 0,
    });
    expect(
      holdOf(row('/journeys/tending-the-grief'), HERE, PLAIN, on(false))?.page
    ).toBe('sales');
    expect(
      holdOf(row('/journeys/bone-deep'), HERE, PLAIN, on(true))?.page
    ).toBe('sales');
    expect(
      holdOf(row('/journeys/bone-deep/dashboard'), HERE, PLAIN, on(true))?.page
    ).toBe('inside');
  });

  it('holds a card only on a desktop, an inside at every width', () => {
    const on = (wide: boolean) => ({
      place: main(),
      wide,
      portals: [portal()],
      now: 0,
    });
    expect(holdOf(card('video'), HERE, PLAIN, on(true))?.page).toBe('piece');
    expect(holdOf(card('video'), HERE, PLAIN, on(false))).toBeNull();
    expect(
      holdOf(row('/journeys/bone-deep/dashboard'), HERE, PLAIN, on(false))?.page
    ).toBe('inside');
    expect(
      holdOf(row('/journeys/bone-deep/dashboard'), HERE, PLAIN, on(true))?.page
    ).toBe('inside');
  });
});
