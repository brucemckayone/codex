/**
 * Reads the page: where its words, its picture and its buttons are, in page
 * pixels from its own top. Nothing here decides anything (`layout`, `ways`).
 */
import type { Box } from './boxes';
import type { Edges, Measured, Rect } from './layout';
import type { Words } from './ways';

/** Every word on the page: the drawing goes quiet round them. */
const ALL_WORDS = [
  '.fp-line, .fp-what, .fp-meta, .fp-ch h2, .fp-ch p, .fp-acts > *, .fp-btn2',
  '.fp-needs b, .fp-needs span, .dr-quiet',
  '.fp-try h2, .fp-try p, .fp-also b, .fp-also span',
  '.fp-one h3, .fp-one h4, .fp-one p',
  '.fp-flag h3, .fp-flag p, .fp-stages li, .fp-rail b, .fp-rail__s',
  '.fp-free h2, .fp-free p, .fp-oth h3, .fp-oth p',
  '.fp-end h2, .fp-lines p, .fp-begin__b b, .fp-begin__c, .vf a, .vf p',
].join();
/** The bar lies over the page, and is not in it. */
const BAR = '.vb .dr-me span, .vb nav a, .vb .dr-burger';
/** What no root may cross. */
const KEPT_CLEAR = [
  '.fp-name, .fp-top .fp-line, .fp-top .fp-what, .fp-top .fp-acts > *, .fp-top .fp-meta',
  ':is(.fp-wood, .fp-alive, .fp-burn, .fp-soil) :is(.fp-ch h2, .fp-ch p)',
  '.fp-needs b, .fp-needs span, .fp-needs__all a, .dr-quiet',
  '.fp-try h2, .fp-try p, .fp-also b, .fp-also span',
  '.fp-one h3, .fp-one h4, .fp-one p, .fp-shot',
].join();
/** Whole things, not words: their own box is where they are. */
const WHOLE = '.fp-shot, .dr-btn, .fp-btn3, button';

const PHONE = 700;

export function measurer(root: HTMLElement) {
  const every = (selector: string, from: ParentNode = root) => [
    ...from.querySelectorAll<HTMLElement>(selector),
  ];
  const one = (selector: string) => root.querySelector<HTMLElement>(selector);

  /** How far the page's own corner is from the document's. */
  const corner = () => {
    const box = root.getBoundingClientRect();
    return { x: box.left, y: box.top };
  };
  const boxIn = (box: DOMRect, at: { x: number; y: number }): Box => [
    box.left - at.x,
    box.top - at.y,
    box.width,
    box.height,
  ];

  /**
   * Where the words really are: the lines themselves, not the boxes they were
   * given, so open space stays open.
   */
  function linesOf(element: HTMLElement): Box[] {
    const at = corner();
    if (element.matches(WHOLE)) {
      const box = element.getBoundingClientRect();
      return box.width ? [boxIn(box, at)] : [];
    }
    const range = document.createRange();
    range.selectNodeContents(element);
    return [...range.getClientRects()]
      .filter((box) => box.width > 1)
      .map((box) => boxIn(box, at));
  }
  /** One box round all the lines of each. */
  const wholeOf = (element: HTMLElement): Box[] => {
    const edges = round(linesOf(element));
    return edges
      ? [[edges.l, edges.t, edges.r - edges.l, edges.b - edges.t]]
      : [];
  };
  const round = (boxes: readonly Box[]): Edges | null =>
    boxes.length
      ? {
          l: Math.min(...boxes.map(([x]) => x)),
          t: Math.min(...boxes.map(([, y]) => y)),
          r: Math.max(...boxes.map(([x, , w]) => x + w)),
          b: Math.max(...boxes.map(([, y, , h]) => y + h)),
        }
      : null;
  const wordsIn = (selector: string) => round(every(selector).flatMap(wholeOf));

  const rectOf = (element: Element): Rect => {
    const at = corner();
    const box = element.getBoundingClientRect();
    return {
      x: box.left - at.x,
      y: box.top - at.y,
      w: box.width,
      h: box.height,
    };
  };
  const edgesOf = (element: Element): Edges => {
    const { x, y, w, h } = rectOf(element);
    return { l: x, t: y, r: x + w, b: y + h };
  };

  return {
    one,
    rectOf,
    linesOf,
    wholeOf,
    /** Where the page's own top is in the document: it moves only when the page is laid out. */
    top: () => root.getBoundingClientRect().top + window.scrollY,

    /** Null when a part the picture hangs from is not there. */
    page(): Measured | null {
      const name = one('.fp-name');
      const burn = one('.fp-burn');
      const inn = one('.fp-inn');
      const lake = wordsIn('.fp-wtr h2, .fp-wtr p');
      const shot = one('.fp-shot');
      const figure = one('.fp-figure');
      const begin = one('.fp-begin__b');
      const words = one('.fp-top__r');
      if (!name || !burn || !inn || !lake || !figure || !begin || !words)
        return null;
      return {
        vw: document.documentElement.clientWidth,
        vh: window.innerHeight,
        H: root.offsetHeight,
        phone: window.innerWidth < PHONE,
        name: rectOf(name),
        corner: rectOf(words).y,
        burn: rectOf(burn).y,
        inn: rectOf(inn).y,
        lake,
        shot: shot && rectOf(shot),
        figure: rectOf(figure),
        begin: rectOf(begin),
        river:
          wordsIn('.fp-rail b, .fp-rail__s, .fp-more__all a') ??
          wordsIn('.fp-flag h3, .fp-flag p, .fp-stages li, .fp-btn3'),
      };
    },

    words(): Words {
      const shot = one('.fp-shot');
      const flagPicture = one('.fp-flag .fp-print');
      return {
        corner: wordsIn(
          '.fp-top .fp-line, .fp-top .fp-what, .fp-top .fp-acts > *, .fp-top .fp-meta'
        ),
        wood: wordsIn('.fp-wood h2, .fp-wood p'),
        alive: wordsIn('.fp-alive h2, .fp-alive p'),
        needs: wordsIn(
          '.fp-burn .fp-ch h2, .fp-needs b, .fp-needs span, .fp-needs__all a, .fp-burn .dr-quiet'
        ),
        shot: shot && edgesOf(shot),
        try_: wordsIn('.fp-try h2, .fp-try p, .fp-also b, .fp-also span'),
        one: wordsIn(
          '.fp-soil .fp-ch h2, .fp-one h3, .fp-one h4, .fp-one p, .fp-one .fp-also b, .fp-one .fp-also span, .fp-soil .dr-quiet'
        ),
        jour: wordsIn('.fp-jour .fp-ch h2, .fp-jour .fp-ch p'),
        flag: wordsIn('.fp-flag h3, .fp-flag p, .fp-btn3, .fp-stages li'),
        flagPicture: flagPicture && edgesOf(flagPicture),
        rail: every('.fp-rail li').map(edgesOf),
        railWords: wordsIn('.fp-rail b, .fp-rail__s'),
        free: wordsIn('.fp-free h2, .fp-free p, .fp-free .dr-btn'),
        oth: wordsIn('.fp-oth h3, .fp-oth p, .fp-oth .fp-btn2'),
        last: wordsIn('.fp-end h2, .fp-lines p'),
      };
    },

    /** Every line of words on the page and in the bar over it. */
    everyLine: (): Box[] =>
      [...every(ALL_WORDS), ...every(BAR, document)].flatMap(linesOf),
    /** Every block of words, whole. */
    everyBlock: (): Box[] => every(ALL_WORDS).flatMap(wholeOf),
    keptClear: (): Box[] => every(KEPT_CLEAR).flatMap(wholeOf),
    every,
  };
}

export type Measurer = ReturnType<typeof measurer>;
