/**
 * What travels: something the two pages both have. It is found and measured
 * on the page that leaves, and again on the one that has come; a copy goes
 * from the one place to the other, over both pages and under the frame, and
 * ends lying on the real one, so nothing jumps when it is taken away.
 */
import {
  type Box,
  type Flight,
  flyDrawing,
  flyPicture,
  flyWords,
  type Setting,
} from './paths';
import { copyDrawing } from './still';
import { type How, howOf, plain } from './which';

export const MARK = 'data-travels';

/** Something that can travel, where it stands. */
export interface Stood {
  mark: string;
  how: How;
  el: Element;
  box: Box;
  /** The corner of a picture, in per cent. */
  round: number;
  /** Words only: what they say and how they are set. */
  words: string;
  set: Setting | null;
  /** Its own copy, taken while it was still there. */
  copy: HTMLElement | SVGElement | null;
}

const onScreen = (r: DOMRect) =>
  r.width > 1 &&
  r.height > 1 &&
  r.bottom > 8 &&
  r.top < innerHeight - 8 &&
  r.right > 8 &&
  r.left < innerWidth - 8;
export const isOnScreen = (el: Element): boolean =>
  onScreen(el.getBoundingClientRect());

let pen: CanvasRenderingContext2D | null = null;
/** How light a colour is, 0 to 255. It can be written in many ways, so it is painted and read. */
export function lightOf(colour: string): number {
  if (!pen) {
    const dot = document.createElement('canvas');
    dot.width = dot.height = 1;
    pen = dot.getContext('2d', { willReadFrequently: true });
  }
  if (!pen) return 0;
  pen.clearRect(0, 0, 1, 1);
  pen.fillStyle = colour;
  pen.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = pen.getImageData(0, 0, 1, 1).data;
  return r * 0.3 + g * 0.6 + b * 0.1;
}

/** How words are set, from the words themselves: what holds them can be wider, or padded. */
function settingOf(el: Element): Setting | null {
  const range = document.createRange();
  const all: DOMRect[] = [];
  const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (words.nextNode()) {
    range.selectNodeContents(words.currentNode);
    all.push(...range.getClientRects());
  }
  const lines = all.filter((r) => r.width > 0);
  const line = lines[0];
  if (!line) return null;
  const style = getComputedStyle(el);
  return {
    line,
    size: Number.parseFloat(style.fontSize),
    lines: new Set(lines.map((r) => Math.round(r.top / 6))).size,
  };
}

function roundOf(el: Element, box: Box): number {
  const radius = getComputedStyle(el).borderTopLeftRadius;
  const n = Number.parseFloat(radius) || 0;
  return Math.min(50, radius.includes('%') ? n : (n / (box.width || 1)) * 100);
}

const drawingIn = (el: Element): Element | null =>
  el.localName === 'svg' ? el : el.querySelector('svg');

/** As it is seen where it stands: a part can be left out there, and only there. */
function seen(drawing: Element): SVGElement {
  const copy = copyDrawing(drawing) as SVGElement;
  const parts = copy.querySelectorAll<SVGElement>('*');
  for (const [i, part] of [...drawing.querySelectorAll('*')].entries()) {
    const there = parts[i];
    if (there && getComputedStyle(part).display === 'none') {
      there.style.display = 'none';
    }
  }
  return copy;
}

/** The first picture in it, as a copy that needs nothing round it. */
function pictureOf(el: Element): HTMLElement | null {
  const image =
    el instanceof HTMLImageElement
      ? el
      : el.querySelector<HTMLImageElement>('img');
  if (!image?.complete || !image.naturalWidth) return null;
  const copy = document.createElement('span');
  // Its torn edge goes with it.
  if (el.classList.contains('ink-edge')) copy.className = 'ink-edge';
  const picture = document.createElement('img');
  picture.decoding = 'sync';
  picture.alt = '';
  picture.src = image.currentSrc || image.src;
  picture.style.objectPosition = getComputedStyle(image).objectPosition;
  copy.appendChild(picture);
  return copy;
}

/** How words are set, for a copy that stands outside what they stand in. */
const TYPE = [
  'font',
  'letterSpacing',
  'lineHeight',
  'color',
  'textAlign',
  'textTransform',
  'textWrap',
  'whiteSpace',
  'wordSpacing',
  'overflowWrap',
  'hyphens',
] as const;
function wordsOf(el: Element, set: Setting | null): HTMLElement {
  const copy = document.createElement('div');
  copy.textContent = el.textContent;
  const style = getComputedStyle(el);
  for (const name of TYPE) copy.style[name] = style[name];
  // In a box just as wide as its words a rounding would break the line.
  if (set?.lines === 1) copy.style.whiteSpace = 'nowrap';
  return copy;
}

function copyOf(
  el: Element,
  how: How,
  set: Setting | null
): HTMLElement | SVGElement | null {
  if (how === 'words') return wordsOf(el, set);
  if (how === 'picture') return pictureOf(el);
  const drawing = drawingIn(el);
  return drawing && seen(drawing);
}

/** Everything in `within` that can travel and is on the screen, in the page's order. */
export function stoodIn(within: Iterable<Element>, keep: boolean): Stood[] {
  const out: Stood[] = [];
  const look = (el: Element) => {
    const mark = el.getAttribute(MARK);
    const how = howOf(mark);
    if (!mark || !how) return;
    // A drawing is where its lines are: what holds it can be wider.
    const drawing = how === 'drawing' ? drawingIn(el) : null;
    const box = (drawing ?? el).getBoundingClientRect();
    if (!onScreen(box)) return;
    const set = how === 'words' ? settingOf(el) : null;
    if (
      how === 'words' &&
      !(
        set &&
        onScreen(
          new DOMRect(
            set.line.left,
            set.line.top,
            set.line.width,
            set.line.height
          )
        )
      )
    )
      return;
    out.push({
      mark,
      how,
      el,
      box,
      round: how === 'picture' ? roundOf(el, box) : 0,
      words: how === 'words' ? (el.textContent ?? '') : '',
      set,
      copy: keep ? copyOf(el, how, set) : null,
    });
  };
  for (const root of within) {
    look(root);
    for (const el of root.querySelectorAll(`[${MARK}]`)) look(el);
  }
  return out;
}

/** The thing a way in belongs to: its picture and its rings stand beside the link, not in it. */
export const holderOf = (link: Element): Element =>
  link.closest('article, li') ?? link;

/** One copy, and the way it goes. */
interface Going extends Flight {
  copy: HTMLElement | SVGElement;
}

export interface Flying extends Going {
  /**
   * What it was, on the same way: the one goes over into the other, so that
   * it begins as it stood and ends as it will stand. None for a picture,
   * which is the same at both ends.
   */
  was: Going | null;
  /** It comes nearer. What is larger, and so has more in it, is seen on the way. */
  grows: boolean;
  /** Copy it again, as it is now: it may be drawn once more when it knows its size. */
  again: (() => void) | null;
  /** Going to a film: it gives way to what stands there. */
  yields: boolean;
}

export interface Way {
  back: boolean;
  /** Where the copies lie. */
  sheet: HTMLElement;
  /** What stood there stays until the next page is uncovered, so it is not on its way too. */
  stays: boolean;
}

/** From where it stood to where it stands now. Null when there is nothing fit to show on the way. */
export function flying(from: Stood, to: Stood, way: Way): Flying | null {
  const { sheet, back } = way;
  const old = way.stays ? null : from.copy;
  const lay = (
    copy: HTMLElement | SVGElement,
    width: number,
    height: number
  ) => {
    copy.classList.add('dr-fly', `dr-fly--${from.how}`);
    if (to.el.closest('.in-dark')) copy.classList.add('in-dark');
    copy.style.width = `${width}px`;
    copy.style.height = `${height}px`;
    sheet.appendChild(copy);
  };
  /** The same way, for the copy that has the size of where it began. */
  const turned = (copy: HTMLElement | SVGElement, there: Flight): Going => {
    const [end, start] = there.frames;
    return { ...there, copy, frames: [start, end] };
  };

  if (from.how === 'words') {
    const [a, b] = [from.set, to.set];
    if (!a || !b || plain(from.words) !== plain(to.words)) return null;
    /** Where its first line lies in it is asked, not worked out. */
    const inner = (copy: HTMLElement | SVGElement, set: Setting, box: Box) => {
      lay(copy, box.width, box.height);
      return (
        settingOf(copy)?.line ?? {
          ...boxOf(set.line),
          left: set.line.left - box.left,
          top: set.line.top - box.top,
        }
      );
    };
    const copy = wordsOf(to.el, b);
    const flight = flyWords(a, { ...b, box: to.box }, inner(copy, b, to.box));
    return {
      ...flight,
      copy,
      was:
        old &&
        turned(
          old,
          flyWords(b, { ...a, box: from.box }, inner(old, a, from.box))
        ),
      grows: b.size >= a.size,
      again: null,
      yields: false,
    };
  }

  if (from.how === 'drawing') {
    const copy = copyOf(to.el, 'drawing', null);
    if (!copy) return null;
    lay(copy, to.box.width, to.box.height);
    if (old) lay(old, from.box.width, from.box.height);
    return {
      ...flyDrawing(from.box, to.box),
      copy,
      was: old && turned(old, flyDrawing(to.box, from.box)),
      grows: to.box.width >= from.box.width,
      again: () => {
        const now = copyOf(to.el, 'drawing', null);
        if (!now) return;
        copy.setAttribute('viewBox', now.getAttribute('viewBox') ?? '');
        copy.replaceChildren(...now.childNodes);
      },
      yields: false,
    };
  }

  // The card's own picture, both ways: the film's place may have none yet.
  const copy = back ? (pictureOf(to.el) ?? from.copy) : from.copy;
  if (!copy) return null;
  lay(copy, to.box.width, to.box.height);
  return {
    ...flyPicture(
      { ...boxOf(from.box), round: from.round },
      { ...boxOf(to.box), round: to.round }
    ),
    copy,
    was: null,
    grows: !back,
    again: null,
    yields: !back,
  };
}

/** A DOMRect does not spread. */
const boxOf = ({ left, top, width, height }: Box): Box => ({
  left,
  top,
  width,
  height,
});
