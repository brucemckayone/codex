/**
 * The page's own letters, as the drawing needs them: the name, to press into
 * the paper, and Begin, for the roots to grow into. Drawn just where the page
 * sets them, so the drawn letters lie on the real ones. As the prototype drew
 * them (`press` and `finish` in `front/elements/page.js`).
 */
import type { Point } from './boxes';
import type { PressPlan } from './pressed';

interface Corner {
  x: number;
  y: number;
}
/** Where its words are, from the page's own corner. */
function wordsAt(element: Element, corner: Corner) {
  const range = document.createRange();
  range.selectNodeContents(element);
  const box = range.getBoundingClientRect();
  return {
    x: box.left - corner.x,
    middle: box.top - corner.y + box.height / 2,
    w: box.width,
  };
}

function sheet(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w);
  canvas.height = Math.round(h);
  return canvas.getContext('2d', { willReadFrequently: true });
}

/** Set as the page sets them, `z` times the size. */
function setLike(
  pen: CanvasRenderingContext2D,
  style: CSSStyleDeclaration,
  z: number
) {
  pen.font = `${style.fontWeight} ${Number.parseFloat(style.fontSize) * z}px ${style.fontFamily}`;
  pen.letterSpacing = `${Number.parseFloat(style.letterSpacing) * z || 0}px`;
  pen.textBaseline = 'alphabetic';
}

/** Their typeface is in: until then they are other letters. */
export async function typefaceOf(element: Element): Promise<void> {
  const style = getComputedStyle(element);
  await document.fonts
    .load(
      `${style.fontWeight} 100px ${style.fontFamily}`,
      element.textContent ?? undefined
    )
    .catch(() => []);
}

export interface NameLetters {
  /** Where they lie on the page: x, y, w, h. */
  box: [number, number, number, number];
  sharp: { w: number; h: number; pixels: Uint8Array };
  plan: PressPlan;
}

export function nameLetters(
  element: HTMLElement,
  corner: Corner,
  k: number
): NameLetters | null {
  const words = element.textContent ?? '';
  const style = getComputedStyle(element);
  const size = Number.parseFloat(style.fontSize);
  const at = wordsAt(element, corner);
  const pad = Math.ceil(46 * k);
  const w = Math.ceil(at.w + pad * 2);
  const h = Math.ceil(size * 0.86 + pad * 2);
  const z = Math.min(2, 4096 / w);
  const fine = sheet(w * z, h * z);
  const plain = sheet(w, h);
  if (!fine || !plain) return null;

  setLike(fine, style, z);
  const m = fine.measureText(words);
  const line =
    at.middle + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 / z;
  const top = Math.round(line - m.actualBoundingBoxAscent / z - pad);
  fine.fillText(words, pad * z, (line - top) * z);
  setLike(plain, style, 1);
  plain.fillText(words, pad, line - top);

  const { canvas } = fine;
  const sharp = fine.getImageData(0, 0, canvas.width, canvas.height);
  const soft = plain.getImageData(0, 0, w, h).data;
  const letters = new Float32Array(w * h);
  for (let i = 0; i < letters.length; i++) letters[i] = soft[i * 4 + 3] / 255;
  return {
    box: [at.x - pad, top, w, h],
    sharp: {
      w: canvas.width,
      h: canvas.height,
      pixels: new Uint8Array(sharp.data.buffer),
    },
    plan: { letters, w, h, size },
  };
}

export interface EndLetters {
  /** Where the square they are drawn in lies on the page. */
  box: [number, number, number, number];
  /** 0 to 255 a point, `n` by `n`. */
  mask: Uint8Array<ArrayBuffer>;
  n: number;
  /** On the upper and the lower edges of the letters: where roots come and go. */
  tops: Point[];
  feet: Point[];
}

const FINE = 768;

export function endLetters(
  element: HTMLElement,
  corner: Corner,
  k: number,
  phone: boolean
): EndLetters | null {
  const words = element.textContent ?? '';
  const n = FINE;
  const at = wordsAt(element, corner);
  const side = Math.ceil(at.w * 1.06);
  const x = at.x - (side - at.w) / 2;
  const z = n / side;
  const pen = sheet(n, n);
  if (!pen) return null;
  setLike(pen, getComputedStyle(element), z);
  const m = pen.measureText(words);
  const line =
    n * 0.5 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  pen.fillText(words, (at.x - x) * z, line);
  const y =
    at.middle +
    (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 / z -
    line / z;

  const { data } = pen.getImageData(0, 0, n, n);
  const mask = new Uint8Array(n * n);
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3];

  const tops: Point[] = [];
  const feet: Point[] = [];
  const every = Math.round((phone ? 21 : 32 * k) * z);
  for (let u = Math.round(every * 0.7); u < n; u += every) {
    let high = -1;
    let low = -1;
    for (let v = 0; v < n; v++) {
      if (mask[v * n + u] <= 128) continue;
      if (high < 0) high = v;
      low = v;
    }
    if (high < 0) continue;
    tops.push([x + u / z, y + high / z + 7 * k]);
    feet.push([x + u / z, y + low / z]);
  }
  return { box: [x, y, side, side], mask, n, tops, feet };
}

/** The picture of the mark, as a square of how much each point is covered. */
export async function markMask(src: string, n = 384) {
  const image = new Image();
  image.src = src;
  await image.decode().catch(() => {});
  const pen = sheet(n, n);
  if (!pen || !image.naturalWidth) return null;
  const room = n * 0.76;
  const z = Math.min(room / image.naturalWidth, room / image.naturalHeight);
  const w = image.naturalWidth * z;
  const h = image.naturalHeight * z;
  pen.drawImage(image, (n - w) / 2, (n - h) / 2, w, h);
  const { data } = pen.getImageData(0, 0, n, n);
  const mask = new Uint8Array(n * n);
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3];
  return { mask, n };
}
