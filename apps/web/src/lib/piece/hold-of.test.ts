/**
 * @vitest-environment jsdom
 *
 * What a press holds (Codex-4mxee.10.18): a desktop's film or article card
 * (step 2), a link into one of your portals' insides or to a sales page
 * (step 3), and a link to For you (step 4, its own `for-you-hold.ts`); and
 * which held page a link could open, before it is pressed (step 7).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SidebarPortal } from '$lib/components/layout/SidebarRail/sidebar-lists';
import type { ForYouPage } from '$lib/for-you/for-you-of';
import { PICKS_COOKIE } from '$lib/for-you/picks';
import { forYouHoldOf } from './for-you-hold';
import {
  heldPageOf,
  holdOf,
  insideHoldOf,
  pieceHoldOf,
  salesHoldOf,
} from './hold-of';
import { backWord } from './piece-page';

// For you's own drawing from the copy is the page's (`for-you-of`); here,
// only what the press makes of it.
const drawn = vi.hoisted(() => ({
  view: null as unknown,
  asked: [] as unknown[],
}));
vi.mock('$lib/for-you/for-you-of', () => ({
  forYouOf: (...args: unknown[]) => {
    drawn.asked.push(args);
    return drawn.view;
  },
}));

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
  it('holds a plain press on a film’s, an article’s or a recording’s card: its title, picture and boxes', () => {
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
    // A recording is held on its player's skeleton (step 3b).
    expect(pieceHoldOf(card('audio'), HERE, PLAIN, main(), 0)?.kind).toBe(
      'audio'
    );
  });

  it('holds nothing for a portal, a new tab, another link on the card or a link elsewhere', () => {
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

  it('holds the world the pressed card shows, as its card says it (step 5): For you’s Your portal', () => {
    const yours = [portal()];
    const article = document.createElement('article');
    article.className = 'pp';
    article.style.setProperty('--pf-bg', 'rgb(29 31 23)');
    article.style.setProperty('--pf-g1', 'rgb(2 91 69)');
    article.style.setProperty('--pf-g2', 'rgb(129 60 31)');
    const link = document.createElement('a');
    link.className = 'pp__head';
    link.href = `${ORIGIN}/journeys/bone-deep/dashboard`;
    article.appendChild(link);
    document.body.appendChild(article);
    expect(insideHoldOf(link, HERE, PLAIN, yours, 0)?.ground).toEqual({
      bg: 'rgb(29 31 23)',
      g1: 'rgb(2 91 69)',
      g2: 'rgb(129 60 31)',
    });
  });

  it('holds no world for a card that has not said its colours, or a link in no card: the dark ground', () => {
    const yours = [portal()];
    const article = document.createElement('article');
    article.className = 'pp';
    // its world has said two of its three colours so far
    article.style.setProperty('--pf-bg', 'rgb(29 31 23)');
    article.style.setProperty('--pf-g1', 'rgb(2 91 69)');
    const link = document.createElement('a');
    link.href = `${ORIGIN}/journeys/bone-deep/dashboard`;
    article.appendChild(link);
    document.body.appendChild(article);
    expect(insideHoldOf(link, HERE, PLAIN, yours, 0)).not.toHaveProperty(
      'ground'
    );
    expect(
      insideHoldOf(row('/journeys/bone-deep/dashboard'), HERE, PLAIN, yours, 0)
    ).not.toHaveProperty('ground');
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

describe('forYouHoldOf', () => {
  const VIEW = { data: {}, remember: null } as unknown as ForYouPage;
  const frame = {
    org: { id: 'o1', slug: 'of-blood-and-bones', name: 'Of Blood & Bones' },
    user: { name: 'Sam Viewer' },
    sets: null,
    setsLater: null,
  };
  const forYou = () => row('/');
  const place = () => {
    const el = main();
    el.getBoundingClientRect = () => ({
      top: 64,
      left: 280,
      width: 1160,
      height: 900,
      right: 1440,
      bottom: 964,
      x: 280,
      y: 64,
      toJSON: () => ({}),
    });
    return el;
  };

  afterEach(() => {
    drawn.view = null;
    drawn.asked = [];
    vi.restoreAllMocks();
  });

  it('holds a plain press to For you from another place: the view the copy draws, in the place’s box at the page’s top', () => {
    drawn.view = VIEW;
    window.scrollY = 300;
    const held = forYouHoldOf(forYou(), HERE, PLAIN, frame, place(), 11);
    expect(held).toEqual({
      page: 'for-you',
      href: '/',
      view: VIEW,
      org: frame.org,
      user: frame.user,
      // the router scrolls to the top when it lands: the box lies as it will then
      box: { top: 364, left: 280, width: 1160 },
      at: 11,
    });
    window.scrollY = 0;
  });

  it('draws it as the page does, with the picks memory the browser’s cookie carries', () => {
    drawn.view = VIEW;
    vi.spyOn(document, 'cookie', 'get').mockReturnValue(
      `${PICKS_COOKIE}=2026-12-19.abc`
    );
    forYouHoldOf(forYou(), HERE, PLAIN, frame, place(), 0);
    const [org, sets, words] = drawn.asked[0] as [
      unknown,
      unknown,
      { now: string; picksMemory: string | null },
    ];
    expect(org).toBe(frame.org);
    expect(sets).toBe(frame);
    expect(typeof words.now).toBe('string');
    expect(words.picksMemory).toBe('2026-12-19.abc');
  });

  it('holds nothing when the copy cannot draw it yet: the move is a plain one, nothing guessed', () => {
    drawn.view = null;
    expect(forYouHoldOf(forYou(), HERE, PLAIN, frame, place(), 0)).toBeNull();
  });

  it('holds nothing from For you itself, for a new tab, another site, another page, or with no frame', () => {
    drawn.view = VIEW;
    const there = new URL(`${ORIGIN}/`);
    expect(forYouHoldOf(forYou(), there, PLAIN, frame, place(), 0)).toBeNull();
    expect(
      forYouHoldOf(
        forYou(),
        HERE,
        { ...PLAIN, altKey: true },
        frame,
        place(),
        0
      )
    ).toBeNull();
    expect(
      forYouHoldOf(
        row('http://elsewhere.lvh.me/'),
        HERE,
        PLAIN,
        frame,
        place(),
        0
      )
    ).toBeNull();
    expect(
      forYouHoldOf(row('/watch'), HERE, PLAIN, frame, place(), 0)
    ).toBeNull();
    expect(forYouHoldOf(forYou(), HERE, PLAIN, null, place(), 0)).toBeNull();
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

describe('heldPageOf', () => {
  it('names the held page a press could open, from the link alone', () => {
    expect(heldPageOf(card('video'), HERE, true)).toBe('piece');
    expect(heldPageOf(card('article'), HERE, true)).toBe('piece');
    expect(heldPageOf(row('/journeys/bone-deep/dashboard'), HERE, false)).toBe(
      'inside'
    );
    expect(heldPageOf(row('/journeys/bone-deep'), HERE, false)).toBe('sales');
    expect(heldPageOf(row('/'), HERE, false)).toBe('for-you');
  });

  it('names none for a phone’s card (its peek’s), a link elsewhere or to the place it is on', () => {
    expect(heldPageOf(card('video'), HERE, false)).toBeNull();
    expect(heldPageOf(row('/watch'), HERE, true)).toBeNull();
    expect(heldPageOf(row('/explore'), HERE, true)).toBeNull();
    expect(heldPageOf(row('http://elsewhere.test/'), HERE, true)).toBeNull();
    const sales = new URL(`${ORIGIN}/journeys/bone-deep`);
    expect(heldPageOf(row('/journeys/bone-deep'), sales, true)).toBeNull();
    expect(heldPageOf(row('/journeys/bone-deep/dashboard'), sales, true)).toBe(
      'inside'
    );
  });

  it('reads a portal’s card by where it goes, not by its class', () => {
    expect(heldPageOf(card('journey', '/journeys/bone-deep'), HERE, true)).toBe(
      'sales'
    );
  });

  it('names the page each hold it makes opens', () => {
    const on = {
      place: main(),
      wide: true,
      portals: [portal()],
      now: 0,
    };
    for (const link of [
      card('video'),
      row('/journeys/bone-deep/dashboard'),
      row('/journeys/bone-deep'),
    ]) {
      expect(holdOf(link, HERE, PLAIN, on)?.page).toBe(
        heldPageOf(link, HERE, true)
      );
    }
  });
});
