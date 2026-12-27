/**
 * A cover, drawn in this browser for both grounds. The drawing itself is in
 * `./drawing.worker`; this reads the photograph and saves what comes back.
 *
 * It saves PNG everywhere. The inks and strengths are few and exact, so a PNG
 * keeps them and weighs little, while a browser's WebP would blur them; and
 * Safari makes no WebP at all.
 */
import {
  COVER_ENGRAVING_SIZE,
  type CoverEngravingGround,
} from '@codex/validation/pure';
import { logger } from '$lib/observability';
import type { DrawingAnswer, DrawingAsk } from './drawing.worker';

const [WIDTH, HEIGHT] = COVER_ENGRAVING_SIZE;

/** After this long a picture that has not come is one that can't be read. */
const READ_WITHIN_MS = 30_000;

/** Each ground's drawing, as a PNG data URL. */
export type DrawnCover = Record<CoverEngravingGround, string>;

/**
 * `unreadable`: the photograph did not come, or its server won't let a page
 * read it. `undrawn`: it came, and this browser could not draw it.
 */
export type DrawCoverResult =
  | { ok: true; drawings: DrawnCover }
  | { ok: false; why: 'unreadable' | 'undrawn' };

/** The photograph, or null when it can't be read. */
async function readPhotograph(url: string): Promise<HTMLImageElement | null> {
  const photograph = new Image();
  // Without this a canvas may show another site's picture but not read it.
  photograph.crossOrigin = 'anonymous';
  photograph.src = url;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), READ_WITHIN_MS);
  });
  try {
    return await Promise.race([
      photograph.decode().then(
        () => photograph,
        () => null
      ),
      late,
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** A canvas's 2d context, or null where the browser has none to give. */
function sheet(width: number, height: number): CanvasRenderingContext2D | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', { willReadFrequently: true });
}

/**
 * The photograph's pixels at twice the drawing's size, three numbers each. It
 * fills the shape from its middle, as every page crops a cover, over white
 * where it is see-through.
 */
function pixelsOf(photograph: HTMLImageElement): DrawingAsk['rgb'] | null {
  const width = WIDTH * 2;
  const height = HEIGHT * 2;
  const context = sheet(width, height);
  if (!context) return null;
  const scale = Math.max(
    width / photograph.naturalWidth,
    height / photograph.naturalHeight
  );
  const w = photograph.naturalWidth * scale;
  const h = photograph.naturalHeight * scale;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.drawImage(photograph, (width - w) / 2, (height - h) / 2, w, h);
  const { data } = context.getImageData(0, 0, width, height);
  const rgb = new Uint8Array(width * height * 3);
  for (let from = 0, to = 0; from < data.length; from += 4, to += 3) {
    rgb[to] = data[from];
    rgb[to + 1] = data[from + 1];
    rgb[to + 2] = data[from + 2];
  }
  return rgb;
}

/** One drawing from the worker, or null when it stopped. */
function ask(
  worker: Worker,
  question: DrawingAsk
): Promise<DrawingAnswer | null> {
  return new Promise((resolve) => {
    worker.onmessage = ({ data }: MessageEvent<DrawingAnswer>) => resolve(data);
    worker.onerror = () => resolve(null);
    worker.postMessage(question);
  });
}

function toPng(drawing: DrawingAnswer): string | null {
  const context = sheet(WIDTH, HEIGHT);
  if (!context) return null;
  context.putImageData(new ImageData(drawing, WIDTH, HEIGHT), 0, 0);
  const png = context.canvas.toDataURL('image/png');
  // A browser that is out of memory answers `data:,` rather than failing.
  return png.startsWith('data:image/png') ? png : null;
}

/** Draws the cover at `url` for each ground in turn. Never rejects. */
export async function drawCover(url: string): Promise<DrawCoverResult> {
  const photograph = await readPhotograph(url);
  if (!photograph) return { ok: false, why: 'unreadable' };

  let worker: Worker | undefined;
  try {
    const rgb = pixelsOf(photograph);
    if (!rgb) return { ok: false, why: 'undrawn' };
    const hired = new Worker(new URL('./drawing.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker = hired;
    const draw = async (ground: CoverEngravingGround) => {
      const question = { rgb, width: WIDTH, height: HEIGHT, ground };
      const drawing = await ask(hired, question);
      return drawing && toPng(drawing);
    };
    // One after the other: each holds the picture several times over, and a
    // phone may not have room for two.
    const paper = await draw('paper');
    const dark = paper && (await draw('dark'));
    return paper && dark
      ? { ok: true, drawings: { paper, dark } }
      : { ok: false, why: 'undrawn' };
  } catch (error) {
    logger.warn('cover_drawing.failed', { error: String(error) });
    return { ok: false, why: 'undrawn' };
  } finally {
    worker?.terminate();
  }
}
