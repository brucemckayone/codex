/**
 * The portals' world renderer (Codex-4mxee.10.1; prototype H `kit/sharedgl.js`):
 * every world on a page through ONE WebGL context, each copied into its own
 * view's plain 2D canvas, which costs no context at all.
 *
 * THE CONTEXT. The org layout's fullpage ShaderHero lends its own
 * (`ShaderHero/lent-context.ts`), so a page with the brand's shader and any
 * number of worlds holds one context. Only where nothing is lent (a page
 * outside the org layout) does this module make one of its own, on a canvas
 * never shown; and it gives that one up the moment a context is lent, so
 * there are never two.
 *
 * HOW A WORLD IS DRAWN. Into a framebuffer of this module's own on the
 * context, never into the lender's drawing buffer, in this module's own
 * animation frame; then read back without stalling (a pixel buffer and a
 * fence, collected on a later frame) and put into the view's canvas.
 *
 * WHAT IT COSTS, AND WHEN IT DRAWS (the brief's "keep"):
 *  - at most MAX_PIXELS a view, and at most MAX_PIXELS drawn in one frame;
 *  - a live view at most 30 frames a second (`gap`);
 *  - nothing for a view off the screen, in a hidden tab, or under something
 *    that covers it (its own box is not what the page shows at its middle);
 *  - under reduced motion each view once, still, and again only when its
 *    size or colours change;
 *  - with no WebGL2 `addWorldView` returns null, and the view's own CSS
 *    ground stays;
 *  - a lost context: nothing is drawn while it lasts, each canvas keeps the
 *    frame it showed (never a black box), and everything is made again when
 *    it comes back.
 */

import {
  borrowContext,
  isLending,
  onLentContext,
} from '../ShaderHero/lent-context';
import { bindOutput } from '../ShaderHero/output-target';
import {
  createProgram,
  createQuad,
  VERTEX_SHADER,
} from '../ShaderHero/webgl-utils';
import type { WorldPalette } from './world-colours';
import type { PortalWorldId, WorldArc } from './world-model';
import {
  WORLD_FRAGMENTS,
  WORLD_UNIFORMS,
  type WorldUniform,
} from './worlds.glsl';

/** Soft light needs few pixels: no view, and no frame, draws more than this. */
export const MAX_PIXELS = 400_000;
/** A live view's frames: 30 a second at most. */
export const LIVE_GAP_MS = 1000 / 30;
/** Of a view's CSS size: soft light reads the same at half the points. */
export const DEFAULT_SCALE = 0.5;
/** How often a live view looks again whether something covers it. */
const COVER_CHECK_MS = 500;

/** What a world is drawn with, one frame. */
export interface WorldFrame {
  world: PortalWorldId;
  palette: WorldPalette;
  arc: WorldArc;
  /** Seconds of the world's own clock. */
  time: number;
  dim: number;
  hold: number;
  /** Up to four boxes of words (x, y, half-width, half-height; canvas-height units, y up). */
  quiet?: Float32Array;
  qdim?: number;
  qt?: Float32Array;
  drift?: readonly [number, number];
  low?: number;
}

/** A frame drawn off screen and read back: RGBA rows from the top. */
export interface Captured {
  // Its own buffer (not a view of a shared one), as `ImageData` takes.
  pixels: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}

export interface WorldViewOptions {
  /** Names the view in the cost probe. */
  name: string;
  /** The box the view belongs to: something else at its middle covers it. */
  host: Element;
  /** This frame's picture, or null to draw nothing yet. */
  frame: (now: number) => WorldFrame | null;
  /** Of the canvas's CSS size (default a half). */
  scale?: number;
  /** Each shown frame, as it lands in the canvas. */
  onShown?: (shot: Captured) => void;
}

export interface WorldView {
  /** Start showing frames (the first is drawn as the view comes on screen). */
  start(): void;
  /** Move (true) or hold still (false); never moves under reduced motion. */
  live(on: boolean): void;
  /** Draw it again: its colours or lift changed. */
  redraw(): void;
  /** Draw `frame` off screen at the view's size (or `size`) and read it back. */
  capture(
    frame: WorldFrame,
    size?: { width: number; height: number }
  ): Promise<Captured>;
  /** The size it draws at now, in pixels. */
  size(): { width: number; height: number };
  stop(): void;
  readonly frames: number;
}

type Uniforms = Readonly<Record<WorldUniform, WebGLUniformLocation | null>>;
interface Program {
  prog: WebGLProgram;
  U: Uniforms;
}

interface Gpu {
  gl: WebGL2RenderingContext;
  /** Its own hidden canvas, when nothing was lent. */
  own: HTMLCanvasElement | null;
  vao: WebGLVertexArrayObject;
  quad: ReturnType<typeof createQuad>;
  fbo: WebGLFramebuffer;
  rb: WebGLRenderbuffer;
  fw: number;
  fh: number;
  progs: Map<PortalWorldId, Program | null>;
}

interface Read {
  view: View | null;
  pbo: WebGLBuffer;
  fence: WebGLSync;
  width: number;
  height: number;
  done: (shot: Captured) => void;
  fail: () => void;
}

interface Capture {
  view: View;
  frame: WorldFrame;
  width: number;
  height: number;
  resolve: (shot: Captured) => void;
  reject: (reason: Error) => void;
}

interface View {
  id: number;
  name: string;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  host: Element;
  frame: WorldViewOptions['frame'];
  onShown: WorldViewOptions['onShown'];
  scale: number;
  started: boolean;
  wantLive: boolean;
  seen: boolean;
  dirty: boolean;
  reading: boolean;
  last: number;
  frames: number;
  covered: boolean;
  coverAt: number;
  io: IntersectionObserver;
  ro: ResizeObserver;
  cw: number;
  ch: number;
}

/**
 * What the renderer has done, for tests: worlds drawn, frames shown, and
 * contexts of its own made (0 wherever the hero lends one).
 */
export const stats = { drawn: 0, shown: 0, made: 0 };

let gpu: Gpu | null = null;
const views = new Set<View>();
const reads: Read[] = [];
const captures: Capture[] = [];
let raf = 0;
let timer = 0;
let vid = 0;
let wired = false;

const reducedQuery = () =>
  typeof matchMedia === 'function'
    ? matchMedia('(prefers-reduced-motion: reduce)')
    : null;
const reduced = () => reducedQuery()?.matches ?? false;
/** Whether the reader asks for reduced motion: every world then holds still. */
export const prefersReducedMotion = reduced;

function forget(): void {
  // Every object on a lost or given-up context is dead: forgotten, never deleted.
  gpu = null;
  for (const read of reads.splice(0)) read.fail();
  for (const capture of captures.splice(0))
    capture.reject(new Error('context gone'));
  for (const view of views) {
    view.reading = false;
    view.dirty = true;
  }
}

function wire(): void {
  if (wired || typeof document === 'undefined') return;
  wired = true;
  document.addEventListener('visibilitychange', kick);
  reducedQuery()?.addEventListener('change', () => {
    for (const view of views) view.dirty = true;
    kick();
  });
  onLentContext((event) => {
    // Lent: a context of our own is given up (never two). Lost, restored or
    // taken back: everything made on it is dead. Either way the next frame
    // starts again on whatever is lent now, or on one of our own.
    if (event === 'lent' && gpu?.own) dropOwn();
    else forget();
    if (event !== 'lost') kick();
  });
}

/** Give up our own context: a context was lent, so it is no longer needed. */
function dropOwn(): void {
  const gl = ownGl;
  forget();
  ownCanvas = null;
  ownGl = null;
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
}

/** Our own context, on a canvas never shown: made once, kept until a context is lent. */
function ownContext(): WebGL2RenderingContext | null {
  if (ownGl) return ownGl;
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 2;
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
    });
  } catch {
    gl = null;
  }
  if (!gl) return null;
  stats.made += 1;
  canvas.addEventListener('webglcontextlost', (event) => {
    // Without this the browser never gives it back.
    event.preventDefault();
    if (gpu?.own === canvas) forget();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    if (ownCanvas === canvas) kick();
  });
  ownCanvas = canvas;
  ownGl = gl;
  return gl;
}
let ownCanvas: HTMLCanvasElement | null = null;
let ownGl: WebGL2RenderingContext | null = null;

/** The one context, set up for worlds; null with no WebGL2 or while lost. */
function context(): Gpu | null {
  const lent = borrowContext();
  if (gpu) {
    if (gpu.own ? !lent : gpu.gl === lent)
      return gpu.gl.isContextLost() ? null : gpu;
    if (gpu.own) dropOwn();
    else forget();
  }
  // The lent context is lost: wait for it, never make a second.
  if (!lent && isLending()) return null;
  const gl = lent ?? ownContext();
  const own = lent ? null : ownCanvas;
  if (!gl || gl.isContextLost()) return null;
  const vao = gl.createVertexArray();
  const fbo = gl.createFramebuffer();
  const rb = gl.createRenderbuffer();
  if (!vao || !fbo || !rb) return null;
  let quad: ReturnType<typeof createQuad>;
  try {
    gl.bindVertexArray(vao);
    quad = createQuad(gl);
  } catch {
    return null;
  } finally {
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  gpu = { gl, own, vao, quad, fbo, rb, fw: 0, fh: 0, progs: new Map() };
  return gpu;
}

function program(g: Gpu, world: PortalWorldId): Program | null {
  if (g.progs.has(world)) return g.progs.get(world) ?? null;
  const prog = createProgram(
    g.gl,
    VERTEX_SHADER,
    WORLD_FRAGMENTS[world],
    `portal_world:${world}`
  );
  const made: Program | null = prog
    ? {
        prog,
        U: Object.fromEntries(
          WORLD_UNIFORMS.map((name) => [
            name,
            g.gl.getUniformLocation(prog, name),
          ])
        ) as Uniforms,
      }
    : null;
  g.progs.set(world, made);
  return made;
}

const NO_BOXES16 = new Float32Array(16);
const NO_BOXES8 = new Float32Array(8);

/** Draw `frame` at width x height into the framebuffer and start reading it back. */
function draw(
  g: Gpu,
  frame: WorldFrame,
  width: number,
  height: number
): Omit<Read, 'view' | 'done' | 'fail'> | null {
  const { gl } = g;
  const P = program(g, frame.world);
  if (!P) return null;
  if (g.fw < width || g.fh < height) {
    g.fw = Math.max(g.fw, width);
    g.fh = Math.max(g.fh, height);
    gl.bindRenderbuffer(gl.RENDERBUFFER, g.rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, g.fw, g.fh);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, g.fbo);
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.RENDERBUFFER,
      g.rb
    );
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, g.fbo);
  gl.viewport(0, 0, width, height);
  gl.useProgram(P.prog);
  gl.bindVertexArray(g.vao);
  g.quad.bind(P.prog);
  const { U } = P;
  const [c1, c2, c3, bg] = frame.palette;
  gl.uniform2f(U.u_res, width, height);
  gl.uniform1f(U.u_time, frame.time);
  gl.uniform1f(U.u_travel, frame.arc.travel);
  gl.uniform1f(U.u_depth, frame.arc.depth);
  gl.uniform1f(U.u_dawn, frame.arc.dawn);
  gl.uniform1f(U.u_phase, frame.arc.phase);
  gl.uniform3f(U.u_c1, c1[0], c1[1], c1[2]);
  gl.uniform3f(U.u_c2, c2[0], c2[1], c2[2]);
  gl.uniform3f(U.u_c3, c3[0], c3[1], c3[2]);
  gl.uniform3f(U.u_bg, bg[0], bg[1], bg[2]);
  gl.uniform4fv(U.u_q, frame.quiet ?? NO_BOXES16);
  gl.uniform1f(U.u_dim, frame.dim);
  gl.uniform1f(U.u_hold, frame.hold);
  gl.uniform1f(U.u_qdim, frame.qdim ?? 0);
  gl.uniform4fv(U.u_qt, frame.qt ?? NO_BOXES8);
  gl.uniform2f(U.u_drift, frame.drift?.[0] ?? 0, frame.drift?.[1] ?? 0);
  gl.uniform1f(U.u_low, frame.low ?? 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  const pbo = gl.createBuffer();
  let fence: WebGLSync | null = null;
  if (pbo) {
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, width * height * 4, gl.STREAM_READ);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  }
  // As every renderer expects to find it (lent-context.ts).
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  bindOutput(gl);
  gl.flush();
  if (!pbo || !fence) {
    if (pbo) gl.deleteBuffer(pbo);
    return null;
  }
  stats.drawn += 1;
  return { pbo, fence, width, height };
}

/** The read's rows, flipped: WebGL's start at the bottom. */
function collect(g: Gpu, read: Read): Captured {
  const { gl } = g;
  const { width, height } = read;
  const raw = new Uint8Array(width * height * 4);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, read.pbo);
  gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, raw);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  gl.deleteBuffer(read.pbo);
  gl.deleteSync(read.fence);
  const pixels = new Uint8ClampedArray(width * height * 4);
  const row = width * 4;
  for (let y = 0; y < height; y += 1) {
    pixels.set(
      raw.subarray((height - 1 - y) * row, (height - y) * row),
      y * row
    );
  }
  return { pixels, width, height };
}

function sizeOf(view: View): { width: number; height: number } {
  const rect = view.canvas.getBoundingClientRect();
  view.cw = Math.round(rect.width);
  view.ch = Math.round(rect.height);
  let width = Math.max(2, Math.round(rect.width * view.scale));
  let height = Math.max(2, Math.round(rect.height * view.scale));
  const over = (width * height) / MAX_PIXELS;
  if (over > 1) {
    width = Math.max(2, Math.floor(width / Math.sqrt(over)));
    height = Math.max(2, Math.floor(height / Math.sqrt(over)));
  }
  return { width, height };
}

function isLive(view: View): boolean {
  return view.wantLive && !reduced();
}

/** Whether something other than its own box shows at its middle. */
function coveredNow(view: View, now: number): boolean {
  if (now - view.coverAt < COVER_CHECK_MS) return view.covered;
  view.coverAt = now;
  const rect = view.canvas.getBoundingClientRect();
  const x = (Math.max(rect.left, 0) + Math.min(rect.right, innerWidth)) / 2;
  const y = (Math.max(rect.top, 0) + Math.min(rect.bottom, innerHeight)) / 2;
  const hit = document.elementFromPoint(x, y);
  view.covered = hit !== null && !view.host.contains(hit);
  return view.covered;
}

/** On the screen, started, and with a frame to draw: a first one, or the next of a live one. */
function waiting(view: View): boolean {
  return view.started && view.seen && (view.dirty || isLive(view));
}

function due(view: View, now: number): boolean {
  if (!waiting(view) || view.reading || !view.canvas.isConnected) return false;
  if (!view.dirty && now - view.last < LIVE_GAP_MS - 2) return false;
  return !coveredNow(view, now);
}

function land(view: View, shot: Captured): void {
  view.reading = false;
  if (!view.canvas.isConnected) return;
  if (view.canvas.width !== shot.width || view.canvas.height !== shot.height) {
    view.canvas.width = shot.width;
    view.canvas.height = shot.height;
  }
  view.ctx.putImageData(
    new ImageData(shot.pixels, shot.width, shot.height),
    0,
    0
  );
  view.frames += 1;
  stats.shown += 1;
  view.onShown?.(shot);
}

function tick(now: number): void {
  raf = 0;
  const g = context();
  if (!g) return;
  const { gl } = g;
  // The reads that have landed.
  for (let i = 0; i < reads.length; ) {
    const read = reads[i];
    if (gl.getSyncParameter(read.fence, gl.SYNC_STATUS) === gl.SIGNALED) {
      reads.splice(i, 1);
      read.done(collect(g, read));
    } else i += 1;
  }
  if (document.hidden) return;
  let budget = MAX_PIXELS;
  for (const capture of captures.splice(0)) {
    const made = draw(g, capture.frame, capture.width, capture.height);
    budget -= capture.width * capture.height;
    if (!made) {
      capture.reject(new Error('world did not draw'));
      continue;
    }
    reads.push({
      ...made,
      view: capture.view,
      done: capture.resolve,
      fail: () => capture.reject(new Error('context gone')),
    });
  }
  for (const view of [...views]) {
    if (!view.canvas.isConnected) {
      drop(view);
      continue;
    }
    if (!due(view, now)) continue;
    const frame = view.frame(now);
    if (!frame) continue;
    const { width, height } = sizeOf(view);
    if (width * height > budget && budget < MAX_PIXELS) continue;
    const made = draw(g, frame, width, height);
    if (!made) continue;
    budget -= width * height;
    view.dirty = false;
    view.reading = true;
    // Its own beat: stepped by its gap, started afresh after a long wait.
    view.last =
      now - view.last > LIVE_GAP_MS * 2 ? now : view.last + LIVE_GAP_MS;
    reads.push({
      ...made,
      view,
      done: (shot) => land(view, shot),
      fail: () => {
        view.reading = false;
      },
    });
  }
  schedule();
}

/** Whether anything is waiting on the next frame. */
function wanted(): boolean {
  if (reads.length || captures.length) return true;
  for (const view of views) if (waiting(view) && !view.covered) return true;
  return false;
}

function schedule(): void {
  if (raf || typeof requestAnimationFrame !== 'function') return;
  if (wanted()) {
    raf = requestAnimationFrame(tick);
    return;
  }
  // Only covered views wait: look again a little later, not every frame.
  if (!timer && [...views].some((view) => waiting(view) && view.covered)) {
    timer = window.setTimeout(() => {
      timer = 0;
      for (const view of views) {
        view.covered = false;
        view.coverAt = Number.NEGATIVE_INFINITY;
      }
      kick();
    }, COVER_CHECK_MS);
  }
}

function kick(): void {
  if (typeof document !== 'undefined' && document.hidden) return;
  schedule();
}

function drop(view: View): void {
  views.delete(view);
  view.io.disconnect();
  view.ro.disconnect();
  for (let i = captures.length - 1; i >= 0; i -= 1) {
    if (captures[i].view === view)
      captures.splice(i, 1)[0].reject(new Error('view stopped'));
  }
}

/**
 * A world on `canvas` (a plain 2D canvas: any number cost no context). Null
 * with no WebGL2 at all: the view's own CSS ground stays.
 */
export function addWorldView(
  canvas: HTMLCanvasElement,
  options: WorldViewOptions
): WorldView | null {
  // No context is made here: the first one is asked for as the first frame is
  // due, by when the org layout's hero has lent its own.
  if (
    typeof document === 'undefined' ||
    typeof WebGL2RenderingContext === 'undefined'
  ) {
    return null;
  }
  wire();
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  vid += 1;
  const view: View = {
    id: vid,
    name: options.name,
    canvas,
    ctx,
    host: options.host,
    frame: options.frame,
    onShown: options.onShown,
    scale: options.scale ?? DEFAULT_SCALE,
    started: false,
    wantLive: false,
    seen: false,
    dirty: true,
    reading: false,
    last: 0,
    frames: 0,
    covered: false,
    coverAt: Number.NEGATIVE_INFINITY,
    cw: 0,
    ch: 0,
    io: new IntersectionObserver((entries) => {
      view.seen = entries.at(-1)?.isIntersecting ?? view.seen;
      kick();
    }),
    ro: new ResizeObserver(() => {
      const rect = canvas.getBoundingClientRect();
      // A still is drawn again only when its size has changed.
      if (
        view.frames &&
        (Math.round(rect.width) !== view.cw ||
          Math.round(rect.height) !== view.ch)
      ) {
        view.dirty = true;
        kick();
      }
    }),
  };
  views.add(view);
  view.io.observe(canvas);
  view.ro.observe(canvas);
  return {
    start() {
      view.started = true;
      view.dirty = true;
      kick();
    },
    live(on) {
      if (view.wantLive === on) return;
      view.wantLive = on;
      view.last = 0;
      view.covered = false;
      view.coverAt = Number.NEGATIVE_INFINITY;
      kick();
    },
    redraw() {
      view.dirty = true;
      kick();
    },
    capture(frame, size) {
      return new Promise<Captured>((resolve, reject) => {
        const { width, height } = size ?? sizeOf(view);
        captures.push({ view, frame, width, height, resolve, reject });
        kick();
      });
    },
    size: () => sizeOf(view),
    stop: () => drop(view),
    get frames() {
      return view.frames;
    },
  };
}

/** Whether this module holds a context of its own now. */
export function ownsContext(): boolean {
  return Boolean(gpu?.own);
}
