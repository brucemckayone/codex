/**
 * How the immersive listening view draws (Codex-4mxee.10.6): within the
 * page's budget (ShaderHero/gl-budget.ts, lane A's "keep"), and on the page's
 * one WebGL context where one is lent.
 *
 * THE CONTEXT. Inside an org the layout's fullpage ShaderHero lends its
 * context (ShaderHero/lent-context.ts), so a second would be the page's
 * second: WebKit keeps 16 and drops the oldest. There the view draws its
 * preset through the lent context into a framebuffer of its own (attached as
 * the context's output, so every renderer, unchanged, draws into it), reads
 * it back without stalling (a pixel buffer and a fence, collected on a later
 * frame) and puts it into its own plain 2D canvas, as the portals' worlds do
 * (PortalWorld/world-gl.ts). With nothing lent (outside the org) it keeps a
 * context of its own on its canvas, as before.
 *
 * WHAT IT COSTS. At most MAX_PIXELS drawn a frame, the window's shape, never
 * more than the device's own pixels; at most 30 frames a second; under
 * reduced motion one still frame, and again only for a new size.
 */
import {
  LIVE_GAP_MS,
  MAX_PIXELS,
} from '$lib/components/ui/ShaderHero/gl-budget';
import {
  bindOutput,
  setOutputTarget,
} from '$lib/components/ui/ShaderHero/output-target';

/** The drawn size for a window: its shape, within the budget and the device. */
export function immersiveSize(
  cssWidth: number,
  cssHeight: number,
  dpr: number
): { width: number; height: number } {
  const area = Math.max(0, cssWidth) * Math.max(0, cssHeight);
  if (area === 0) return { width: 2, height: 2 };
  const scale = Math.min(dpr > 0 ? dpr : 1, Math.sqrt(MAX_PIXELS / area));
  return {
    width: Math.max(2, Math.floor(cssWidth * scale)),
    height: Math.max(2, Math.floor(cssHeight * scale)),
  };
}

/**
 * Whether to draw now. Live: one frame each LIVE_GAP_MS, with a
 * millisecond's slack, so a 60 or 120 Hz screen draws every second or
 * fourth. Reduced motion: only when a frame is wanted (the first, a resize).
 * Never in a tick that has just put a frame in the view (`landed`): a read
 * that lands late would otherwise share its tick with the next draw, and
 * the two would land one tick apart, two frames in one.
 */
export function frameDue(at: {
  now: number;
  last: number;
  reduced: boolean;
  wanted: boolean;
  landed?: boolean;
}): boolean {
  if (at.landed) return false;
  if (at.reduced) return at.wanted;
  return at.now - at.last >= LIVE_GAP_MS - 1;
}

/** A read's rows, the top first: WebGL's start at the bottom. */
export function flipRows(
  raw: Uint8Array,
  width: number,
  height: number
): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const row = width * 4;
  for (let y = 0; y < height; y += 1) {
    pixels.set(
      raw.subarray((height - 1 - y) * row, (height - y) * row),
      y * row
    );
  }
  return pixels;
}

export interface ReadFrame {
  pixels: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}

interface Read {
  pbo: WebGLBuffer;
  fence: WebGLSync;
  width: number;
  height: number;
}

/**
 * The view's own output on a lent context: a framebuffer it draws into, and
 * one read back in flight. Left as every renderer expects to find the
 * context (lent-context.ts): no vertex array bound, the output bound through
 * `bindOutput`.
 */
export class LentTarget {
  readonly #gl: WebGL2RenderingContext;
  readonly #fbo: WebGLFramebuffer;
  readonly #rb: WebGLRenderbuffer;
  #width = 0;
  #height = 0;
  #read: Read | null = null;

  constructor(gl: WebGL2RenderingContext) {
    const fbo = gl.createFramebuffer();
    const rb = gl.createRenderbuffer();
    if (!fbo || !rb)
      throw new Error('immersive: no framebuffer on the lent context');
    this.#gl = gl;
    this.#fbo = fbo;
    this.#rb = rb;
  }

  /** Size its framebuffer (a frame in flight at the old size is dropped). */
  size(width: number, height: number): void {
    if (width === this.#width && height === this.#height) return;
    const gl = this.#gl;
    this.#drop();
    this.#width = width;
    this.#height = height;
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.#rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, width, height);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#fbo);
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.RENDERBUFFER,
      this.#rb
    );
    bindOutput(gl);
  }

  /** A read is in flight: the next frame waits for it. */
  get reading(): boolean {
    return this.#read !== null;
  }

  /**
   * Draw one frame (`render` draws into whatever output is bound: here, this
   * framebuffer) and start reading it back. False while a read is in flight.
   */
  draw(render: () => void): boolean {
    if (this.#read || !this.#width) return false;
    const gl = this.#gl;
    setOutputTarget(gl, this.#fbo);
    try {
      bindOutput(gl);
      gl.viewport(0, 0, this.#width, this.#height);
      render();
    } finally {
      setOutputTarget(gl, null);
    }
    const pbo = gl.createBuffer();
    let fence: WebGLSync | null = null;
    if (pbo) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.#fbo);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
      gl.bufferData(
        gl.PIXEL_PACK_BUFFER,
        this.#width * this.#height * 4,
        gl.STREAM_READ
      );
      gl.readPixels(
        0,
        0,
        this.#width,
        this.#height,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        0
      );
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    bindOutput(gl);
    gl.flush();
    if (!pbo || !fence) {
      if (pbo) gl.deleteBuffer(pbo);
      return false;
    }
    this.#read = { pbo, fence, width: this.#width, height: this.#height };
    return true;
  }

  /** The frame read back, once the GPU has it; null while it has not. */
  collect(): ReadFrame | null {
    const read = this.#read;
    if (!read) return null;
    const gl = this.#gl;
    const status = gl.clientWaitSync(read.fence, 0, 0);
    if (status === gl.TIMEOUT_EXPIRED) return null;
    this.#read = null;
    if (status === gl.WAIT_FAILED) {
      gl.deleteBuffer(read.pbo);
      gl.deleteSync(read.fence);
      return null;
    }
    const raw = new Uint8Array(read.width * read.height * 4);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, read.pbo);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, raw);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteBuffer(read.pbo);
    gl.deleteSync(read.fence);
    return {
      pixels: flipRows(raw, read.width, read.height),
      width: read.width,
      height: read.height,
    };
  }

  #drop(): void {
    const read = this.#read;
    if (!read) return;
    this.#read = null;
    this.#gl.deleteBuffer(read.pbo);
    this.#gl.deleteSync(read.fence);
  }

  /** Give back what it made on the lent context (never the context itself). */
  destroy(): void {
    if (this.#gl.isContextLost()) return;
    this.#drop();
    this.#gl.deleteFramebuffer(this.#fbo);
    this.#gl.deleteRenderbuffer(this.#rb);
  }
}
