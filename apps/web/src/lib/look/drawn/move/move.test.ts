/**
 * A move from one page of the space to the next, as Kit makes it: the old
 * page stands when it is asked, then it is taken away and the new one put
 * there, then `land`. Where things stand is written on them (`data-box`), and
 * what is animated is written down, not played.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Moving } from '$lib/motion/own-moves';
import { ownMoves } from '$lib/motion/own-moves';
import { attach, blocksOf, draw, landNow } from './move';

vi.mock('$lib/observability', () => ({ logger: { warn: vi.fn() } }));
const { logger } = await import('$lib/observability');

// ── The browser's part ──
interface Ran {
  el: Element;
  frames: Record<string, unknown> | Keyframe[];
  options: KeyframeAnimationOptions;
  state: 'paused' | 'playing' | 'cancelled';
  finish: () => void;
}
let ran: Ran[] = [];
function animate(
  this: Element,
  frames: Ran['frames'],
  options: KeyframeAnimationOptions
) {
  let finish = () => {};
  let fail = (_: unknown) => {};
  const finished = new Promise<void>((yes, no) => {
    finish = yes;
    fail = no;
  });
  finished.catch(() => {});
  const one: Ran = { el: this, frames, options, state: 'playing', finish };
  ran.push(one);
  return {
    finished,
    pause: () => {
      one.state = 'paused';
    },
    play: () => {
      one.state = 'playing';
    },
    cancel: () => {
      one.state = 'cancelled';
      fail(new Error('cancelled'));
    },
  };
}

/** Paints a colour written as `rgb(r, g, b)`, and says what was painted. */
const pen = {
  fillStyle: '',
  clearRect() {},
  fillRect() {},
  drawImage() {},
  getImageData() {
    return { data: (this.fillStyle.match(/\d+/g) ?? [0, 0, 0]).map(Number) };
  },
};

beforeEach(() => {
  ran = [];
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame'],
  });
  vi.stubGlobal('scrollY', 0);
  vi.stubGlobal('innerWidth', 1000);
  vi.stubGlobal('innerHeight', 800);
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const [x, y, w, h] = (this.getAttribute('data-box') ?? '0 0 0 0')
        .split(' ')
        .map(Number);
      return new DOMRect(x, y, w, h);
    }
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    pen as never
  );
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(
    400
  );
  Element.prototype.animate = animate as never;
  Range.prototype.getClientRects = function (this: Range) {
    const el = this.startContainer.parentElement as Element;
    return [el.getBoundingClientRect()] as unknown as DOMRectList;
  };
  const real = getComputedStyle;
  vi.stubGlobal('getComputedStyle', (el: Element, part?: string) =>
    part ? ({ height: 'auto' } as CSSStyleDeclaration) : real(el)
  );
});
afterEach(() => {
  landNow();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  // jsdom has neither of its own.
  delete Element.prototype.animate;
  delete Range.prototype.getClientRects;
  document.body.innerHTML = '';
});

// ── The space's part ──
const card = (id: string, y: number, slug = id) => `
  <article data-box="20 ${y} 200 240">
    <span class="pic" data-travels="picture:piece/${id}" data-box="20 ${y} 200 200"><img src="/${id}.webp"></span>
    <a href="/content/${slug}" data-travels="words:piece/${id}" data-box="20 ${y + 205} 180 20" style="font-size: 16px">Breath ${id}</a>
  </article>`;
const HOME = `<div class="dr-page" data-box="0 0 1000 1400">
  <h1 data-box="20 20 400 60">For you</h1>${card('1', 100)}${card('2', 400)}</div>`;
const PIECE = `<div class="dr-page" data-box="0 0 1000 1400">
  <div class="film" data-travels="picture:piece/1" data-box="0 0 1000 560"><b data-box="0 0 1000 560">Play</b></div>
  <h1 data-travels="words:piece/1" data-box="20 580 720 40" style="font-size: 32px">Breath 1</h1>
  <p data-box="20 640 700 90">About it</p></div>`;
const PLAIN = `<div class="dr-page" data-box="0 0 1000 1400">
  <h1 data-box="20 20 400 60">Portals</h1><p data-box="20 700 700 90">Words</p></div>`;

const main = () => document.getElementById('main-content') as HTMLElement;
const layout = () => document.querySelector('.org-layout') as HTMLElement;
const link = (href: string, n = 0) =>
  [...main().querySelectorAll(`:not(.dr-was *)`)].filter(
    (el) => el.getAttribute('href') === href
  )[n] as HTMLElement;
const was = () => document.querySelector<HTMLElement>('.dr-was');
const flies = () => [...document.querySelectorAll<HTMLElement>('.dr-fly')];
/** The words on their way: each goes as it was and as it will be. */
const goes = () => [...new Set(flies().map((el) => el.textContent))];

function stand(page: string) {
  document.body.innerHTML = `
    <div class="org-layout" style="background-color: rgb(250, 243, 230)">
      <nav class="dr-panel"><a href="/content/1" data-box="0 80 200 40"><i data-travels="words:piece/1" data-box="0 90 90 20" style="font-size: 16px">Breath 1</i></a></nav>
      <main id="main-content">${page}</main>
    </div>`;
}

const ids: Record<string, string> = {
  '/': '/_org/[slug]/(space)',
  '/portals': '/_org/[slug]/(space)/portals',
  '/studio': '/_org/[slug]/studio',
};
const end = (path: string) => ({
  url: new URL(path, location.origin),
  route: { id: ids[path] ?? '/_org/[slug]/(space)/content/[contentSlug]' },
});
function go(from: string, to: string, more: Partial<Moving> = {}): Moving {
  return {
    from: end(from),
    to: end(to),
    type: 'link',
    complete: new Promise(() => {}),
    ...more,
  };
}
const press = (target: Element | undefined) =>
  ({ target }) as unknown as MouseEvent;
const BACK = { type: 'popstate', delta: -1 };

/** Kit takes the old page away and puts the new one there, before whatever else is in the box. */
function change(page: string) {
  main().querySelector(':scope > .dr-page')?.remove();
  main().insertAdjacentHTML('afterbegin', page);
}
/** The whole of a navigation, up to where the move begins to play. */
function navigate(navigation: Moving, page: string) {
  const taken = draw(navigation);
  change(page);
  taken?.land?.();
  return taken;
}
const frames = () => vi.advanceTimersByTime(40);
const finish = async () => {
  for (const one of ran) one.finish();
  await vi.advanceTimersByTimeAsync(0);
};
const of = (selector: string) => ran.filter((one) => one.el.matches(selector));

function nothingIsLeft() {
  expect(document.querySelectorAll('.dr-was, .dr-moving')).toHaveLength(0);
  expect(layout().hasAttribute('data-was')).toBe(false);
  expect(main().querySelectorAll('[style*="opacity"]')).toHaveLength(0);
  expect(ran.every((one) => one.state === 'cancelled')).toBe(true);
}

describe('any page to any page', () => {
  it('covers the change, then crosses, then is gone', async () => {
    stand(HOME);
    const taken = draw(go('/', '/portals'));
    expect(was()?.textContent).toContain('For you');
    expect(ran).toHaveLength(0);

    change(PLAIN);
    const paper = was()?.style.backgroundColor;
    expect(paper).toBe('rgb(250, 243, 230)');

    taken?.land?.();
    expect(was()?.style.backgroundColor).not.toBe(paper);
    expect(ran.length).toBeGreaterThan(2);
    // Nothing plays before the new page's first picture has been shown.
    expect(ran.every((one) => one.state === 'paused')).toBe(true);
    frames();
    expect(ran.every((one) => one.state === 'playing')).toBe(true);

    await finish();
    nothingIsLeft();
    expect(main().textContent).toContain('Portals');
  });

  it('goes down the page, and on Back up it', () => {
    const delay = (text: string) =>
      Number(
        ran.find((one) => one.el.textContent?.trim() === text)?.options.delay
      );
    stand(HOME);
    navigate(go('/', '/portals'), PLAIN);
    expect(delay('Portals')).toBeLessThan(delay('Words'));
    landNow();
    ran = [];
    stand(HOME);
    navigate(go('/', '/portals', BACK), PLAIN);
    expect(delay('Portals')).toBeGreaterThan(delay('Words'));
  });

  it('moves nothing that is the same on both, in the same place', () => {
    stand(PLAIN);
    navigate(
      go('/portals', '/content/x'),
      PLAIN.replace('Words', 'Other words')
    );
    expect(of('h1')).toHaveLength(0);
    expect(of('p').length).toBe(2);
  });

  it('brings that back to full, if the page had dimmed while the next one loaded', () => {
    document.head.innerHTML = '<style>main > * { opacity: 0.8 }</style>';
    stand(PLAIN);
    navigate(
      go('/portals', '/content/x'),
      PLAIN.replace('Words', 'Other words')
    );
    document.head.innerHTML = '';
    expect(of('h1').map((one) => one.frames)).toEqual([{ opacity: [0.8, 1] }]);
  });

  it('never touches the frame', () => {
    stand(HOME);
    navigate(go('/', '/portals'), PLAIN);
    expect(of('.dr-panel, .dr-panel *, .org-layout, main')).toHaveLength(0);
  });

  it('lasts no longer than 520 ms, whatever travels', () => {
    stand(HOME);
    navigate(
      go('/', '/content/1', { event: press(link('/content/1')) }),
      PIECE
    );
    for (const { options } of ran) {
      expect(
        Number(options.delay ?? 0) + Number(options.duration)
      ).toBeLessThanOrEqual(520);
    }
  });
});

describe('what both pages have', () => {
  it('goes from what was pressed to its place, and the place is given back', async () => {
    stand(HOME);
    navigate(
      go('/', '/content/1', { event: press(link('/content/1')) }),
      PIECE
    );
    expect(flies().map((el) => el.className)).toEqual([
      'dr-fly dr-fly--picture',
      'dr-fly dr-fly--words',
      'dr-fly dr-fly--words',
    ]);
    expect(flies()[0]?.querySelector('img')?.getAttribute('src')).toContain(
      '/1.webp'
    );
    const title = main().querySelector<HTMLElement>('.dr-page h1');
    expect(title?.style.opacity).toBe('0');
    frames();
    await finish();
    nothingIsLeft();
    expect(title?.style.opacity).toBe('');
  });

  it('is the base move when the page that comes has no place for it', () => {
    stand(HOME);
    navigate(
      go('/', '/content/2', { event: press(link('/content/2')) }),
      PIECE
    );
    expect(flies()).toHaveLength(0);
    expect(ran.length).toBeGreaterThan(0);
  });

  it('is only what was pressed, not the same piece in another row', () => {
    stand(HOME.replace(card('2', 400), card('1', 400)));
    navigate(
      go('/', '/content/1', { event: press(link('/content/1', 1)) }),
      PIECE
    );
    const [start] = of('.dr-fly--picture')[0]?.frames as Keyframe[];
    // The second row's picture stands at 400.
    expect(start?.transform).toMatch(/^translate\(20\.00px,\s*4\d\d/);
  });

  it('leaves from the frame too, and comes home to it, and the frame keeps its own', () => {
    const its = () => document.querySelector<HTMLElement>('.dr-panel i');
    stand(PLAIN);
    const there = document.querySelector('.dr-panel a') as Element;
    navigate(go('/portals', '/content/1', { event: press(there) }), PIECE);
    expect(goes()).toEqual(['Breath 1']);
    expect(at(of('.dr-fly--words')[0])[0]).toContain('translate(0.00px,');
    expect(its()?.style.opacity).toBe('');
    landNow();
    ran = [];
    // No way to it on this page: it is the frame's.
    navigate(go('/content/1', '/portals', BACK), PLAIN);
    expect(at(of('.dr-fly--words')[0])[1]).toContain('translate(0.00px,');
    expect(its()?.style.opacity).toBe('');
    landNow();
    nothingIsLeft();
  });

  it('goes home on Back, to the row it was opened from', () => {
    const rows = HOME.replace(card('2', 400), card('1', 400));
    stand(rows);
    navigate(
      go('/', '/content/1', { event: press(link('/content/1', 1)) }),
      PIECE
    );
    landNow();
    ran = [];
    navigate(go('/content/1', '/', BACK), rows);
    const [, last] = of('.dr-fly--picture')[0]?.frames as Keyframe[];
    expect(last?.transform).toContain('translate(20.00px,400.00px)');
  });
});

/** A portal's drawing, `n` of them told apart by a line of their own. */
const rings = (box: string, size: number, more = '') =>
  `<div data-travels="drawing:portal/p" data-box="0 0 1000 700"><svg viewBox="0 0 ${size} ${size}" data-box="${box}"><g class="names"></g><path class="n${size}"/></svg></div>${more}`;
const INSIDE = `<div class="dr-page" data-box="0 0 1000 1400">
  <h1 data-travels="words:portal/p" data-box="600 20 300 60" style="font-size: 48px">Bone Deep</h1>${rings('40 20 500 500', 560)}</div>`;
const PRACTICE = `<div class="dr-page" data-box="0 0 1000 1400">
  ${rings('20 20 200 200', 200)}<b data-travels="words:portal/p" data-box="20 230 120 24" style="font-size: 20px">Bone Deep</b>
  <h1 data-box="300 20 600 50">Tuning Fork</h1></div>`;
const at = (one: Ran | undefined) =>
  (one?.frames as Keyframe[]).map((frame) => String(frame.transform));

describe('a step within one page', () => {
  const step = (from: string, to: string, more: Partial<Moving> = {}) =>
    go(
      `/journeys/p/dashboard?at=${from}`,
      `/journeys/p/dashboard?at=${to}`,
      more
    );

  it('takes what both views have, whatever was pressed, there and back', () => {
    for (const [first, then, more] of [
      [INSIDE, PRACTICE, {}],
      [PRACTICE, INSIDE, BACK],
    ] as const) {
      stand(first);
      navigate(step('home', 'fork', more), then);
      const kinds = flies().map((el) => el.getAttribute('class'));
      expect(kinds.filter((name) => name?.includes('words'))).toHaveLength(2);
      expect(kinds.filter((name) => name?.includes('drawing'))).toHaveLength(2);
      landNow();
      nothingIsLeft();
      ran = [];
    }
  });

  const LINE = (id: string, y: number) =>
    `<li data-box="20 ${y} 200 40"><a href="/journeys/p/dashboard?at=${id}" data-box="20 ${y} 200 40"><b data-travels="words:practice/${id}" data-box="20 ${y} 150 20" style="font-size: 16px">${id}</b></a></li>`;
  const LIST = LINE('fork', 300) + LINE('drum', 360) + LINE('bell', 420);
  const practice = (id: string) =>
    `<article class="dr-page" data-box="0 0 1000 1400"><ul data-box="0 280 220 200">${LIST}</ul>
    <h1 data-travels="words:practice/${id}" data-box="300 20 600 50" style="font-size: 40px">${id}</h1></article>`;

  it('takes the name in the line that was pressed to the title, and no other', () => {
    stand(practice('fork'));
    const [, drum] = main().querySelectorAll('li a');
    navigate(step('fork', 'drum', { event: press(drum) }), practice('drum'));
    expect(goes()).toEqual(['drum']);
    const [from, to] = at(ran.find((one) => one.el === flies()[0]));
    expect(from).toContain('20.00px,');
    expect(to).toContain('300.00px,');
  });

  it('takes it home to that line on Back', () => {
    // The second was opened from its line before this; the third never was.
    for (const id of ['drum', 'bell']) {
      stand(practice(id));
      navigate(step(id, 'fork', BACK), practice('fork'));
      expect(goes()).toEqual([id]);
      const [from, to] = at(ran.find((one) => one.el === flies()[0]));
      expect(from).toContain('300.00px,');
      expect(to).toContain('20.00px,');
      landNow();
      ran = [];
    }
  });

  it('is only the soak from a button that is no line of it', () => {
    stand(practice('fork'));
    navigate(step('fork', 'drum'), practice('drum'));
    expect(flies()).toHaveLength(0);
    // The page is an article of its own, and is taken apart all the same:
    // its list stays, its title goes and the other comes.
    expect(of('article')).toHaveLength(0);
    expect(of('li')).toHaveLength(0);
    expect(of('h1')).toHaveLength(2);
  });

  /** As the app's shared dialog stands: under the body, not in the page. */
  const finishes = () => {
    const finish = document.createElement('div');
    finish.setAttribute('role', 'dialog');
    finish.setAttribute('data-box', '0 0 1000 800');
    finish.innerHTML = '<button>Go on</button>';
    document.body.appendChild(finish);
    return finish;
  };

  it('comes in alone from under a finish that hid the page', () => {
    stand(practice('fork'));
    const finish = finishes();
    navigate(
      step('fork', 'drum', {
        event: press(finish.querySelector('button') ?? undefined),
      }),
      practice('drum')
    );
    expect(was()?.textContent).toBe('');
    expect(flies()).toHaveLength(0);
    expect(of('.dr-was *')).toHaveLength(0);
    expect(of('h1').map((one) => one.frames)).toEqual([{ opacity: [0, 1] }]);
    landNow();

    // Nor does what both views have: it was not seen where it stood.
    stand(PRACTICE);
    finishes();
    navigate(step('fork', 'home'), INSIDE);
    expect(flies()).toHaveLength(0);
  });

  it('wears the dark of the page it goes to', () => {
    const dark = (page: string) => page.replace('dr-page', 'dr-page in-dark');
    stand(dark(PRACTICE));
    navigate(step('fork', 'home'), dark(INSIDE));
    expect(flies()).toHaveLength(4);
    expect(flies().every((el) => el.classList.contains('in-dark'))).toBe(true);
  });

  it('does not take two pages for one because they begin alike', () => {
    const long = (end: string) =>
      `<div class="dr-page" data-box="0 0 1000 200">${'The path so far. '.repeat(40)}${end}</div>`;
    stand(long('Fork'));
    navigate(step('fork', 'drum'), long('Drum'));
    expect(of('.dr-page')).toHaveLength(2);
  });

  it('leaves what stands in the same place where it is', () => {
    stand(PRACTICE);
    navigate(step('fork', 'drum'), PRACTICE.replace('Tuning Fork', 'Drum'));
    expect(flies()).toHaveLength(0);
    // Only the title is another one.
    expect(of('h1')).toHaveLength(2);
  });
});

describe('words on their way', () => {
  it('begin in the letters they had and end in the ones they will have', () => {
    document.head.innerHTML =
      '<style>a { letter-spacing: 1px } h1 { letter-spacing: 2px }</style>';
    stand(HOME);
    navigate(
      go('/', '/content/1', { event: press(link('/content/1')) }),
      PIECE
    );
    document.head.innerHTML = '';
    const [now, before] = [
      ...document.querySelectorAll<HTMLElement>('.dr-fly--words'),
    ];
    expect(now?.style.letterSpacing).toBe('2px');
    expect(before?.style.letterSpacing).toBe('1px');
    const way = (el: Element | undefined) =>
      at(
        ran.find(
          (one) =>
            one.el === el &&
            'transform' in ((one.frames as Keyframe[])[0] ?? {})
        )
      );
    // Sixteen to thirty-two: each has its own size at its own end.
    expect(way(now).map((frame) => frame.match(/scale\((.+)\)/)?.[1])).toEqual([
      '0.5000',
      '1.0000',
    ]);
    expect(
      way(before).map((frame) => frame.match(/scale\((.+)\)/)?.[1])
    ).toEqual(['1.0000', '2.0000']);
  });

  it('come to lie on the line they stand for, wherever the copy sets its own', () => {
    const real = Range.prototype.getClientRects;
    Range.prototype.getClientRects = function (this: Range) {
      return this.startContainer.parentElement?.closest('.dr-fly')
        ? ([new DOMRect(3, 7, 100, 20)] as unknown as DOMRectList)
        : real.call(this);
    };
    stand(HOME);
    navigate(
      go('/', '/content/1', { event: press(link('/content/1')) }),
      PIECE
    );
    // The title's line is 40 high from 580: its middle is at 600, the copy's at 17.
    const [now] = flies().filter((el) => el.matches('.dr-fly--words'));
    expect(at(ran.find((one) => one.el === now))[1]).toContain(
      'translate(17.00px,583.00px)'
    );
  });

  it('do not go when they are other words', () => {
    stand(HOME);
    navigate(
      go('/', '/content/1', { event: press(link('/content/1')) }),
      PIECE.replace('>Breath 1<', '>Another name<')
    );
    expect(document.querySelectorAll('.dr-fly--words')).toHaveLength(0);
    expect(document.querySelectorAll('.dr-fly--picture')).not.toHaveLength(0);
  });

  it('show the larger of the two on the way: it comes at once, or goes late', () => {
    const comes = (from: string, to: string, more: Partial<Moving>) => {
      stand(from);
      navigate(go('/content/1', '/content/1', more), to);
      const [now] = document.querySelectorAll('.dr-fly--words');
      const fade = ran.find((one) => one.el === now && 'opacity' in one.frames);
      landNow();
      ran = [];
      return Number(fade?.options.delay);
    };
    const small = PIECE.replace('font-size: 32px', 'font-size: 12px').replace(
      '20 580 720 40',
      '20 700 200 20'
    );
    expect(comes(small, PIECE, {})).toBe(0);
    expect(comes(PIECE, small, BACK)).toBeGreaterThan(50);
  });
});

describe('a drawing on its way', () => {
  const into = () => {
    stand(INSIDE);
    return navigate(
      go('/journeys/p/dashboard', '/journeys/p/dashboard'),
      PRACTICE
    );
  };

  it('is what it was, and goes over into what it will be, on one way', () => {
    into();
    const [now, was] = document.querySelectorAll('.dr-fly--drawing');
    expect(now?.querySelector('.n200')).not.toBeNull();
    expect(was?.querySelector('.n560')).not.toBeNull();
    const way = (el: Element | undefined) =>
      ran.find(
        (one) =>
          one.el === el && 'transform' in ((one.frames as Keyframe[])[0] ?? {})
      );
    // From the lines themselves (40, 500 wide), not from the box round them.
    expect(at(way(was))[0]).toBe('translate(40.00px,20.00px) scale(1.0000)');
    expect(at(way(now))[0]).toBe('translate(40.00px,20.00px) scale(2.5000)');
    expect(at(way(was))[1]).toBe('translate(20.00px,20.00px) scale(0.4000)');
    expect(at(way(now))[1]).toBe('translate(20.00px,20.00px) scale(1.0000)');
    const fades = [now, was].map(
      (el) =>
        ran.find((one) => one.el === el && 'opacity' in one.frames)?.frames
    );
    expect(fades).toEqual([{ opacity: [0, 1] }, { opacity: [1, 0] }]);
  });

  it('leaves out what is not shown where it stands', () => {
    document.head.innerHTML =
      '<style>.dr-page .names { display: none }</style>';
    into();
    document.head.innerHTML = '';
    for (const copy of document.querySelectorAll('.dr-fly--drawing')) {
      expect(copy.querySelector<SVGElement>('.names')?.style.display).toBe(
        'none'
      );
      expect(copy.querySelector<SVGElement>('path')?.style.display).toBe('');
    }
  });

  it('is copied once more as it begins: it may have been drawn again at its true size', () => {
    into();
    const real = main().querySelector('.dr-page svg');
    real?.setAttribute('viewBox', '0 0 204 204');
    if (real) real.innerHTML = '<path class="again"/>';
    frames();
    const now = document.querySelector('.dr-fly--drawing');
    expect(now?.getAttribute('viewBox')).toBe('0 0 204 204');
    expect(now?.querySelector('.again')).not.toBeNull();
  });
});

describe('to another ground', () => {
  const dark = () => {
    layout().style.backgroundColor = 'rgb(20, 4, 6)';
  };

  it('opens a hole in the paper, which stays paper', () => {
    stand(HOME);
    const taken = draw(
      go('/', '/content/1', { event: press(link('/content/1')) })
    );
    change(PIECE);
    dark();
    taken?.land?.();
    const [hole] = of('.dr-was');
    expect((hole?.frames as Keyframe[])[0]?.clipPath).toMatch(
      /^polygon\(evenodd/
    );
    expect(was()?.style.backgroundColor).toBe('rgb(250, 243, 230)');
  });

  it('shows the words only where it has opened: their ink is for the next ground', () => {
    stand(HOME);
    const taken = draw(
      go('/', '/content/1', { event: press(link('/content/1')) })
    );
    change(PIECE);
    dark();
    taken?.land?.();
    const words = document.querySelector('.dr-fly--words');
    expect(words?.closest('.dr-moving--under')).not.toBeNull();
    expect(
      document.querySelector('.dr-fly--picture')?.closest('.dr-moving--under')
    ).toBeNull();
    // The page that leaves keeps its own until the hole comes to it.
    const old = was()?.querySelector<HTMLElement>('a[href="/content/1"]');
    expect(old?.style.opacity).toBe('');
    landNow();
    nothingIsLeft();
  });

  it('only fades when nothing on the page was pressed', () => {
    stand(HOME);
    const taken = draw(go('/', '/portals'));
    change(PLAIN);
    dark();
    taken?.land?.();
    expect(of('.dr-was').map((one) => one.frames)).toEqual([
      { opacity: [1, 0] },
    ]);
  });
});

describe('it is over', () => {
  const begun = () => {
    stand(HOME);
    vi.stubGlobal('scrollY', 300);
    navigate(
      go('/', '/content/1', { event: press(link('/content/1')) }),
      PIECE
    );
    frames();
    expect(was()).not.toBeNull();
    expect(layout().hasAttribute('data-was')).toBe(true);
  };

  it.each([
    'pointerdown',
    'keydown',
    'wheel',
  ])('at once at a %s, and that is heard', (name) => {
    begun();
    const heard = vi.fn();
    main().addEventListener(name, heard);
    const event = new Event(name, { bubbles: true, cancelable: true });
    main().querySelector('.dr-page')?.dispatchEvent(event);
    nothingIsLeft();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(false);
  });

  it('at a new width, but not when a phone’s own bar comes back', () => {
    begun();
    vi.stubGlobal('innerHeight', 700);
    dispatchEvent(new Event('resize'));
    expect(was()).not.toBeNull();
    vi.stubGlobal('innerWidth', 700);
    dispatchEvent(new Event('resize'));
    nothingIsLeft();
  });

  it('when the browser stops drawing, but not before it had its whole time', () => {
    stand(HOME);
    const taken = draw(go('/', '/portals'));
    // Kit takes long to change the page.
    vi.advanceTimersByTime(700);
    change(PLAIN);
    taken?.land?.();
    vi.advanceTimersByTime(600);
    expect(was()).not.toBeNull();
    vi.advanceTimersByTime(300);
    nothingIsLeft();
  });

  it('when Kit never gets to the end', () => {
    stand(HOME);
    draw(go('/', '/portals'));
    vi.advanceTimersByTime(899);
    expect(was()).not.toBeNull();
    vi.advanceTimersByTime(1);
    nothingIsLeft();
  });

  it('not because the browser was busy: a late timer is no wait', () => {
    stand(HOME);
    const due: (() => void)[] = [];
    vi.stubGlobal('setTimeout', (then: () => void) => due.push(then));
    const taken = draw(go('/', '/portals'));
    change(PLAIN);
    // Building the page took longer than the whole wait, so its timer is
    // overdue, and runs before Kit gets to say that the page is there.
    due.shift()?.();
    expect(was()).not.toBeNull();
    taken?.land?.();
    expect(ran.length).toBeGreaterThan(0);
  });

  it('when the navigation is given up', async () => {
    stand(HOME);
    draw(
      go('/', '/portals', { complete: Promise.reject(new Error('aborted')) })
    );
    await vi.advanceTimersByTimeAsync(0);
    nothingIsLeft();
  });

  it('when the next one begins, and the first no longer has a say', async () => {
    stand(HOME);
    vi.stubGlobal('scrollY', 300);
    let giveUp = (_: Error) => {};
    const complete = new Promise<void>((_, no) => {
      giveUp = no;
    });
    const first = draw(go('/', '/portals', { complete }));
    vi.advanceTimersByTime(500);
    change(PLAIN);
    const second = draw(go('/portals', '/content/1'));
    expect(document.querySelectorAll('.dr-was')).toHaveLength(1);
    expect(was()?.textContent).toContain('Portals');

    first?.land?.();
    expect(ran).toHaveLength(0);
    // The first one's time comes round, and it fails, while the second still covers.
    giveUp(new Error('aborted'));
    await vi.advanceTimersByTimeAsync(500);
    expect(was()).not.toBeNull();
    expect(layout().hasAttribute('data-was')).toBe(true);

    change(PIECE);
    second?.land?.();
    expect(ran.length).toBeGreaterThan(0);
  });

  it('when the move after it leaves the space', () => {
    begun();
    expect(draw(go('/content/1', '/studio'))).toBeNull();
    nothingIsLeft();
  });
});

it('has what reads a colour ready before the first press, made while nothing is wanted', async () => {
  vi.resetModules();
  const fresh = await import('./move');
  let ready = () => {};
  const cancel = vi.fn();
  vi.stubGlobal('requestIdleCallback', (run: () => void) => {
    ready = run;
    return 7;
  });
  vi.stubGlobal('cancelIdleCallback', cancel);
  const made = vi.mocked(HTMLCanvasElement.prototype.getContext);
  made.mockClear();
  const stop = fresh.attach();
  expect(made).not.toHaveBeenCalled();
  ready();
  expect(made).toHaveBeenCalledTimes(1);
  stand(HOME);
  fresh.draw(go('/', '/portals'));
  expect(made).toHaveBeenCalledTimes(1);
  fresh.landNow();
  stop();
  expect(cancel).toHaveBeenCalledWith(7);
});

describe('it is not drawn', () => {
  it('to the studio: that move stays the app’s', () => {
    stand(HOME);
    expect(draw(go('/', '/studio'))).toBeNull();
    expect(was()).toBeNull();
  });

  it('when the browser has shown it, or nobody is looking: the page is simply there', () => {
    stand(HOME);
    const event = { hasUAVisualTransition: true } as unknown as Event;
    expect(draw(go('/', '/portals', { ...BACK, event }))).toEqual({});
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    expect(draw(go('/', '/portals'))).toEqual({});
    expect(was()).toBeNull();
  });

  it('when it cannot be: the navigation never hears of it', () => {
    stand(HOME);
    vi.spyOn(Element.prototype, 'cloneNode').mockImplementation(() => {
      throw new Error('no copy');
    });
    vi.stubGlobal('scrollY', 300);
    expect(draw(go('/', '/portals'))).toEqual({});
    nothingIsLeft();
    expect(logger.warn).toHaveBeenCalledWith(
      'look.move_not_drawn',
      expect.objectContaining({ error: 'no copy' })
    );
  });

  it('nor when it fails with the copy already lying there', () => {
    stand(HOME);
    const has = document as unknown as { getAnimations?: () => never };
    has.getAnimations = () => {
      throw new Error('none');
    };
    expect(draw(go('/', '/portals'))).toEqual({});
    delete has.getAnimations;
    nothingIsLeft();
  });

  it('nor when it fails halfway', () => {
    stand(HOME);
    const taken = draw(go('/', '/portals'));
    change(PLAIN);
    Element.prototype.animate = () => {
      throw new Error('no motion');
    };
    expect(() => taken?.land?.()).not.toThrow();
    nothingIsLeft();
  });
});

it('keeps the page where it is when Back is pressed: Safari would move it first', () => {
  history.scrollRestoration = 'auto';
  stand(HOME);
  draw(go('/', '/portals'));
  expect(history.scrollRestoration).toBe('manual');
});

it.each([
  ['a ground', 'background-color: rgb(1, 2, 3)'],
  ['an edge', 'border: 1px solid rgb(1, 2, 3)'],
  ['one edge', 'border-top: 1px solid rgb(1, 2, 3)'],
  ['a shadow', 'box-shadow: 0 0 4px red'],
])('keeps a tall thing whole when it paints %s, or that would stay behind', (_, style) => {
  stand(
    `<div class="dr-page" data-box="0 0 1000 1400"><a style="${style}" data-box="0 0 300 500"><b data-box="0 0 300 40">Bone Deep</b></a></div>`
  );
  expect(blocksOf(main().children).map(({ el }) => el.localName)).toEqual([
    'a',
  ]);
});

it('leaves nothing out on a page of very many parts: that would stay behind', () => {
  const many = (n: number, tag: string) =>
    `<${tag} data-box="0 0 90 9"></${tag}>`.repeat(n);
  stand(
    `<div class="dr-page" data-box="0 0 1000 1400">${many(70, 'b')}<section data-box="0 400 1000 400">${many(5, 'i')}</section></div>`
  );
  const names = blocksOf(main().children).map(({ el }) => el.localName);
  expect(names.filter((name) => name === 'b')).toHaveLength(70);
  expect(names.at(-1)).toBe('section');
});

it('keeps it whole for what the styles draw before or after it, too', () => {
  const real = getComputedStyle;
  vi.stubGlobal('getComputedStyle', (el: Element, part?: string) =>
    part === '::after' && el.localName === 'a'
      ? {
          content: '""',
          backgroundColor: 'rgb(1, 2, 3)',
          backgroundImage: 'none',
        }
      : real(el, part)
  );
  stand(
    '<div class="dr-page" data-box="0 0 1000 1400"><a data-box="0 0 300 500"><b data-box="0 0 300 40">Bone Deep</b></a></div>'
  );
  expect(blocksOf(main().children).map(({ el }) => el.localName)).toEqual([
    'a',
  ]);
});

it('looks into a tall thing with no ground of its own, and never into a card', () => {
  stand(HOME.replace('20 100 200 240', '20 100 200 400'));
  const [page] = main().children;
  const parts = blocksOf(page ? [page] : []).map(({ el }) => el.localName);
  expect(parts).toEqual(['h1', 'article', 'article']);
});

it('is taken up with the look and handed back with it', () => {
  const hand = attach();
  expect(ownMoves()).toBe(draw);
  hand();
  expect(ownMoves()).toBeNull();
});
