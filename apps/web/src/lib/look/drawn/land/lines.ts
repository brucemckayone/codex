/**
 * Where the words of a page really are, in page pixels from the corner of one
 * of its elements: for a drawing that keeps off them (`hushed` in `./crew`).
 */
import type { Box } from './boxes';
import type { Edges, Rect } from './layout';

/** One box round them all; null round none. */
const round = (boxes: readonly Box[]): Edges | null =>
  boxes.length
    ? {
        l: Math.min(...boxes.map(([x]) => x)),
        t: Math.min(...boxes.map(([, y]) => y)),
        r: Math.max(...boxes.map(([x, , w]) => x + w)),
        b: Math.max(...boxes.map(([, y, , h]) => y + h)),
      }
    : null;

/**
 * The visitors' bar belongs at the page's top. Come back over the page
 * (`../visit/Start`), it stands somewhere else for a moment: so far from there.
 */
function awayBy(element: Element): number {
  const bar = element.closest('.vb[data-lifted]');
  const page = bar?.closest('.org-layout');
  if (!bar || !page) return 0;
  return bar.getBoundingClientRect().top - page.getBoundingClientRect().top;
}

/** `whole`: what is not words but a thing, a button or a picture: its own box is where it is. */
export function linesIn(root: HTMLElement, whole: string) {
  const every = (selector: string, from: HTMLElement | Document = root) => [
    ...from.querySelectorAll<HTMLElement>(selector),
  ];
  /** In the window, from the corner of `root`. */
  const place = (box: DOMRect, away = 0): Rect => {
    const corner = root.getBoundingClientRect();
    return {
      x: box.left - corner.left,
      y: box.top - corner.top - away,
      w: box.width,
      h: box.height,
    };
  };
  const boxOf = (box: DOMRect, away: number): Box => {
    const { x, y, w, h } = place(box, away);
    return [x, y, w, h];
  };

  /**
   * The lines themselves, not the box they were given, so open space stays
   * open.
   */
  function linesOf(element: HTMLElement): Box[] {
    const away = awayBy(element);
    if (element.matches(whole)) {
      const box = element.getBoundingClientRect();
      return box.width ? [boxOf(box, away)] : [];
    }
    const range = document.createRange();
    range.selectNodeContents(element);
    return [...range.getClientRects()]
      .filter((box) => box.width > 1)
      .map((box) => boxOf(box, away));
  }
  /** One box round all the lines of it. */
  const wholeOf = (element: HTMLElement): Box[] => {
    const edges = round(linesOf(element));
    return edges
      ? [[edges.l, edges.t, edges.r - edges.l, edges.b - edges.t]]
      : [];
  };
  const rectOf = (element: Element): Rect =>
    place(element.getBoundingClientRect(), awayBy(element));

  return {
    every,
    one: (selector: string) => root.querySelector<HTMLElement>(selector),
    linesOf,
    wholeOf,
    /** Round the words of everything it finds; null when there is nothing. */
    wordsIn: (selector: string) => round(every(selector).flatMap(wholeOf)),
    rectOf,
    edgesOf: (element: Element): Edges => {
      const { x, y, w, h } = rectOf(element);
      return { l: x, t: y, r: x + w, b: y + h };
    },
  };
}
