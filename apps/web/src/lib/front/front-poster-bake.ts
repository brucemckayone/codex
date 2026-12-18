/**
 * The world's poster, baked in the studio (Codex-4mxee.12.3; D2 figure 6;
 * H `kit/frontworld.js` and `tools/front-1-poster.mjs`).
 *
 * WHAT IT IS. A frame of the org's own world at its starting moment, read
 * back from the very view the Front draws it in, at the two viewports H bakes
 * at: wide (drawn at 1440 by 900, kept at 720 by 450), tall (390 by 844, kept
 * at 195 by 422), and the share picture at 1200 by 630 from the wide layout.
 * The page paints it in the first HTML and the moving world, started at the
 * same moment, fades in over it without a jump; under reduced motion it is
 * the still.
 *
 * WHERE IT IS DRAWN. In a hidden frame of the selling page's own preview
 * (`/brand-preview/front?bake`), so its words sit where the page puts them
 * and its colours are the saved brand's, read as the page reads them. The
 * studio sizes the frame to each viewport in turn and asks it for that
 * shape; the frame draws and sends the files back; the studio uploads them
 * under the colours the frame drew in. One frame, two sizes, one upload.
 *
 * WHEN. When the studio sees the saved poster is not for the saved colours
 * (after a save, or on opening with a stale one): once per set of colours a
 * visit. The frame says when its poster is already current, and then nothing
 * is drawn.
 */

import {
  FRONT_LOOK_DEFAULTS,
  FRONT_POSTER_SIZES,
  readFront,
} from '@codex/validation/pure';
import { captureWorld } from '$lib/components/ui/PortalWorld/world-driver';
import type { Captured } from '$lib/components/ui/PortalWorld/world-gl';
import type { OrganizationData } from '$lib/types';
import {
  FRONT_ARC,
  FRONT_WORLD,
  lightWithShader,
  topWords,
  worldGround,
} from './front-world';

export const POSTER_BAKE_TYPE = 'codex:front-poster-bake:v1';

/** The hidden frame the studio bakes in: the selling page's preview, in bake mode. */
export const POSTER_BAKE_SRC = '/brand-preview/front?bake';

/** Longest the frame waits for its fonts before it says it is ready: the words' boxes. */
const FONTS_WAIT_MS = 3_000;

export type BakeShape = 'wide' | 'tall';
export type PosterFile = 'wide' | 'tall' | 'share';

/** The frame's viewport for each shape, as H bakes them. */
export const BAKE_VIEWPORTS: Record<
  BakeShape,
  { width: number; height: number }
> = {
  wide: { width: 1440, height: 900 },
  tall: { width: 390, height: 844 },
};

/** What each viewport gives: the share picture is drawn from the wide layout. */
const FILES_AT: Record<BakeShape, readonly PosterFile[]> = {
  wide: ['wide', 'share'],
  tall: ['tall'],
};

const QUALITY = 0.8;

export type BakeMessage =
  /** The frame is drawn: its colours, and whether its poster is already theirs. */
  | {
      type: typeof POSTER_BAKE_TYPE;
      kind: 'ready';
      colours: string;
      current: boolean;
    }
  /** The studio: the frame is at this shape's viewport now; draw it. */
  | { type: typeof POSTER_BAKE_TYPE; kind: 'ask'; shape: BakeShape }
  | {
      type: typeof POSTER_BAKE_TYPE;
      kind: 'baked';
      shape: BakeShape;
      files: Partial<Record<PosterFile, Blob>>;
    }
  | { type: typeof POSTER_BAKE_TYPE; kind: 'failed'; shape: BakeShape };

const SHAPES: readonly BakeShape[] = ['wide', 'tall'];
const isShape = (v: unknown): v is BakeShape => SHAPES.includes(v as BakeShape);

/** A message of this protocol, checked field by field. */
export function isBakeMessage(data: unknown): data is BakeMessage {
  if (!data || typeof data !== 'object') return false;
  const m = data as Record<string, unknown>;
  if (m.type !== POSTER_BAKE_TYPE) return false;
  switch (m.kind) {
    case 'ready':
      return typeof m.colours === 'string' && typeof m.current === 'boolean';
    case 'ask':
    case 'failed':
      return isShape(m.shape);
    case 'baked':
      return isShape(m.shape) && !!m.files && typeof m.files === 'object';
    default:
      return false;
  }
}

/**
 * The org as the bake draws it: its saved Front in the World look with the
 * world behind the words, so the poster is a frame of the first screen it
 * paints under. The org's own centred or low layout is kept; any other is
 * World's own.
 */
export function bakeOrg(org: OrganizationData): OrganizationData {
  const stored = readFront(org.front);
  const own = stored.look === 'world' ? stored.layouts?.top : undefined;
  const top = own && own !== 'side' ? own : FRONT_LOOK_DEFAULTS.world.top;
  return {
    ...org,
    front: JSON.stringify({
      ...stored,
      look: 'world',
      layouts: { ...stored.layouts, top, media: 'world' },
    }),
  };
}

/** A captured frame as a WebP file. */
function encode(shot: Captured): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = shot.width;
  canvas.height = shot.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.putImageData(new ImageData(shot.pixels, shot.width, shot.height), 0, 0);
  return new Promise((resolve) =>
    canvas.toBlob(resolve, 'image/webp', QUALITY)
  );
}

/**
 * The frame's side: this shape's files, drawn from the first screen as it is
 * laid out now. Null when the world cannot draw (no WebGL2) or a file cannot
 * be encoded.
 */
export async function bakeShape(
  top: HTMLElement,
  shape: BakeShape
): Promise<Partial<Record<PosterFile, Blob>> | null> {
  lightWithShader(top);
  const box = top.querySelector('.fr-ground') ?? top;
  const canvas = document.createElement('canvas');
  canvas.className = 'fr-world';
  canvas.setAttribute('aria-hidden', 'true');
  box.appendChild(canvas);
  try {
    const files = FILES_AT[shape];
    const shots = await captureWorld(
      {
        canvas,
        host: top,
        name: 'The Front, its poster',
        world: FRONT_WORLD,
        arc: FRONT_ARC.top,
        ground: () => worldGround(top),
        words: () => topWords(top),
      },
      files.map((file) => {
        const [width, height] = FRONT_POSTER_SIZES[file];
        return { width, height };
      })
    );
    if (!shots) return null;
    const out: Partial<Record<PosterFile, Blob>> = {};
    for (const [i, file] of files.entries()) {
      const shot = shots[i];
      const blob = shot ? await encode(shot) : null;
      if (!blob) return null;
      out[file] = blob;
    }
    return out;
  } finally {
    canvas.remove();
  }
}

/** Two frames: whatever a resize or a font moved has been laid out. */
const settled = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );

/**
 * The frame's side, in bake mode: say it is ready (with its colours, and
 * whether its saved poster is already theirs) once its fonts have loaded,
 * then draw each shape the studio asks for, at the size it has been given.
 * Takes asks only from its parent, on its own origin. Returns the stop.
 */
export function answerBakes(options: {
  colours: string;
  current: boolean;
  top: () => HTMLElement | null;
}): () => void {
  const parent = window.parent;
  if (parent === window) return () => {};
  const send = (message: BakeMessage) =>
    parent.postMessage(message, location.origin);
  const onMessage = async (event: MessageEvent) => {
    if (event.source !== parent || event.origin !== location.origin) return;
    if (!isBakeMessage(event.data) || event.data.kind !== 'ask') return;
    const { shape } = event.data;
    await settled();
    const top = options.top();
    const files = top ? await bakeShape(top, shape).catch(() => null) : null;
    send(
      files
        ? { type: POSTER_BAKE_TYPE, kind: 'baked', shape, files }
        : { type: POSTER_BAKE_TYPE, kind: 'failed', shape }
    );
  };
  window.addEventListener('message', onMessage);
  let stopped = false;
  Promise.race([
    document.fonts.ready,
    new Promise((resolve) => setTimeout(resolve, FONTS_WAIT_MS)),
  ])
    .then(settled)
    .then(() => {
      if (stopped) return;
      send({
        type: POSTER_BAKE_TYPE,
        kind: 'ready',
        colours: options.colours,
        current: options.current,
      });
    });
  return () => {
    stopped = true;
    window.removeEventListener('message', onMessage);
  };
}

/** The hidden frame, as the studio drives it. */
export interface BakeFrame {
  post(message: BakeMessage): void;
  resize(size: { width: number; height: number }): void;
  /** Whether a message event came from this frame. */
  isFrom(event: MessageEvent): boolean;
}

export type BakeOutcome =
  | { kind: 'baked'; colours: string; files: Record<PosterFile, Blob> }
  | { kind: 'current' }
  | { kind: 'failed' };

/**
 * The studio's side: wait for the frame, then size it to each shape's
 * viewport and ask for that shape, and gather the files. Gives up after
 * `timeoutMs` in all (a frame that never loads, a world that never draws).
 */
export function runPosterBake(
  frame: BakeFrame,
  { timeoutMs = 20_000 }: { timeoutMs?: number } = {}
): Promise<BakeOutcome> {
  return new Promise((resolve) => {
    let colours = '';
    let at = 0;
    const files: Partial<Record<PosterFile, Blob>> = {};
    const finish = (outcome: BakeOutcome) => {
      window.removeEventListener('message', onMessage);
      clearTimeout(timer);
      resolve(outcome);
    };
    const ask = () => {
      const shape = SHAPES[at];
      if (!shape) {
        const { wide, tall, share } = files;
        finish(
          wide && tall && share
            ? { kind: 'baked', colours, files: { wide, tall, share } }
            : { kind: 'failed' }
        );
        return;
      }
      frame.resize(BAKE_VIEWPORTS[shape]);
      frame.post({ type: POSTER_BAKE_TYPE, kind: 'ask', shape });
    };
    const onMessage = (event: MessageEvent) => {
      if (!frame.isFrom(event) || !isBakeMessage(event.data)) return;
      const message = event.data;
      if (message.kind === 'ready') {
        if (message.current) return finish({ kind: 'current' });
        colours = message.colours;
        at = 0;
        ask();
      } else if (message.kind === 'baked' && message.shape === SHAPES[at]) {
        Object.assign(files, message.files);
        at += 1;
        ask();
      } else if (message.kind === 'failed') {
        finish({ kind: 'failed' });
      }
    };
    const timer = setTimeout(() => finish({ kind: 'failed' }), timeoutMs);
    window.addEventListener('message', onMessage);
  });
}

/** A file as a data URL, for the upload command (a File cannot cross one). */
export function dataUrlOf(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('unreadable file'));
    reader.readAsDataURL(blob);
  });
}
