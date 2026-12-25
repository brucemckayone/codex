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
  copy: HTMLElement | null;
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

function settingOf(el: Element): Setting | null {
  const range = document.createRange();
  range.selectNodeContents(el);
  const all = [...range.getClientRects()].filter((r) => r.width > 0);
  const line = all[0];
  if (!line) return null;
  const style = getComputedStyle(el);
  return {
    line,
    size: Number.parseFloat(style.fontSize),
    lines: new Set(all.map((r) => Math.round(r.top / 6))).size,
    light: lightOf(style.color),
  };
}

function roundOf(el: Element, box: Box): number {
  const radius = getComputedStyle(el).borderTopLeftRadius;
  const n = Number.parseFloat(radius) || 0;
  return Math.min(50, radius.includes('%') ? n : (n / (box.width || 1)) * 100);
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

/** Everything in `within` that can travel and is on the screen, in the page's order. */
export function stoodIn(within: Iterable<Element>, keep: boolean): Stood[] {
  const out: Stood[] = [];
  const look = (el: Element) => {
    const mark = el.getAttribute(MARK);
    const how = howOf(mark);
    if (!mark || !how) return;
    const box = el.getBoundingClientRect();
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
      copy: keep && how === 'picture' ? pictureOf(el) : null,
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

export interface Flying extends Flight {
  copy: HTMLElement | SVGElement;
  /** Comes in as the other goes: the two do not look alike. */
  melts: boolean;
  /** Going to a film: it gives way to what stands there. */
  yields: boolean;
}

/** How the words of an element are set, for a copy that stands outside it. */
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

/** From where it stood to where it stands now. Null when there is nothing fit to show on the way. */
export function flying(from: Stood, to: Stood, back: boolean): Flying | null {
  let copy: HTMLElement | SVGElement;
  let flight: Flight;
  let melts = false;
  if (from.how === 'words') {
    if (!from.set || !to.set || plain(from.words) !== plain(to.words))
      return null;
    copy = document.createElement('div');
    copy.textContent = to.words;
    const style = getComputedStyle(to.el);
    for (const name of TYPE) copy.style[name] = style[name];
    // In a box just as wide as its words a rounding would break the line.
    if (to.set.lines === 1) copy.style.whiteSpace = 'nowrap';
    const words = flyWords(from.set, { ...to.set, box: to.box });
    melts = words.melts;
    flight = words;
  } else if (from.how === 'drawing') {
    const drawing =
      to.el.localName === 'svg' ? to.el : to.el.querySelector('svg');
    if (!drawing) return null;
    copy = copyDrawing(drawing) as SVGElement;
    flight = flyDrawing(from.box, to.box);
  } else {
    // The card's own picture, both ways: the film's place may have none yet.
    const picture = back ? (pictureOf(to.el) ?? from.copy) : from.copy;
    if (!picture) return null;
    copy = picture;
    flight = flyPicture(
      { ...boxOf(from.box), round: from.round },
      { ...boxOf(to.box), round: to.round }
    );
  }
  copy.classList.add('dr-fly', `dr-fly--${from.how}`);
  if (to.el.closest('.in-dark')) copy.classList.add('in-dark');
  copy.style.width = `${flight.width}px`;
  copy.style.height = `${flight.height}px`;
  return { ...flight, copy, melts, yields: from.how === 'picture' && !back };
}

/** A DOMRect does not spread. */
const boxOf = ({ left, top, width, height }: Box): Box => ({
  left,
  top,
  width,
  height,
});
