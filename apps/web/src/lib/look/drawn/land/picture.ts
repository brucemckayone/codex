/**
 * The page's one WebGL2 picture: compiled without holding the page up, its
 * maps put where the shader reads them, and all of it given back at the end.
 */
import { logger } from '$lib/observability';

const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;

/** Where the shader reads each map. */
export const UNITS = {
  u_field: 0,
  u_film: 1,
  u_pics: 2,
  u_net: 3,
  u_quiet: 4,
  u_fig: 5,
  u_thr: 6,
  u_word: 7,
  u_end: 8,
  u_land: 9,
  u_nma: 10,
  u_nmb: 11,
} as const;
export type MapName = keyof typeof UNITS;

/** How a map's numbers are kept: how many a point, and how fine. */
type Kind = 'fine4' | 'exact4' | 'fine2' | 'bytes4' | 'bytes2';

export interface Picture {
  readonly gl: WebGL2RenderingContext;
  /** Device pixels to one of the page's, as it was last sized. */
  readonly dpr: number;
  readonly lost: boolean;
  /** Fewer than asked for, once the screen falls behind. */
  scale: number;
  size(wide: number, high: number): void;
  /** A number by its name, or 2, 3 or 4 of them, or a list of fours. */
  set(name: string, value: number | ArrayLike<number>, list?: boolean): void;
  map(
    name: MapName,
    kind: Kind,
    w: number,
    h: number,
    numbers: ArrayBufferView | null
  ): void;
  photograph(image: HTMLImageElement): void;
  draw(): void;
  end(): void;
}

export interface PictureAsk {
  /** At most this many device pixels to one, wide and on a phone. */
  most: number;
  gone: AbortSignal;
  /** Its context was taken away: nothing more is drawn. */
  onlost: () => void;
}

const turn = () => new Promise((done) => setTimeout(done, 8));

/** Null where there is no WebGL2, or this shader does not run here. The shader is read only once it is known that it can be drawn. */
export async function openPicture(
  canvas: HTMLCanvasElement,
  read: () => Promise<string>,
  { most, gone, onlost }: PictureAsk
): Promise<Picture | null> {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;
  const giveBack = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  const ready = gl.getExtension('KHR_parallel_shader_compile');
  gl.getExtension('OES_texture_float_linear');
  const shader = await read().catch((error: unknown) => {
    logger.warn('land.shader_not_read', { error: String(error) });
    return null;
  });
  if (shader === null || gone.aborted) {
    giveBack();
    return null;
  }

  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERT],
    [gl.FRAGMENT_SHADER, shader],
  ] as const) {
    const part = gl.createShader(type);
    if (!part) return null;
    gl.shaderSource(part, source);
    gl.compileShader(part);
    gl.attachShader(program, part);
    gl.deleteShader(part);
  }
  gl.linkProgram(program);
  if (ready)
    while (!gl.getProgramParameter(program, ready.COMPLETION_STATUS_KHR)) {
      if (gone.aborted || gl.isContextLost()) break;
      await turn();
    }
  if (gone.aborted || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (!gone.aborted)
      logger.warn('land.shader_failed', {
        said: (gl.getAttachedShaders(program) ?? [])
          .map((part) => gl.getShaderInfoLog(part))
          .join(' ')
          .slice(0, 400),
      });
    giveBack();
    return null;
  }
  gl.useProgram(program);

  // A name the shader does not use is null, and is kept as null: asking for
  // it again every frame makes the browser wait for the graphics card.
  const places = new Map<string, WebGLUniformLocation | null>();
  const place = (name: string) => {
    let at = places.get(name);
    if (at === undefined) {
      at = gl.getUniformLocation(program, name);
      places.set(name, at);
    }
    return at;
  };
  for (const [name, unit] of Object.entries(UNITS))
    gl.uniform1i(place(name), unit);

  const KINDS: Record<Kind, [number, number, number]> = {
    fine4: [gl.RGBA16F, gl.RGBA, gl.FLOAT],
    exact4: [gl.RGBA32F, gl.RGBA, gl.FLOAT],
    fine2: [gl.RG16F, gl.RG, gl.FLOAT],
    bytes4: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
    bytes2: [gl.RG8, gl.RG, gl.UNSIGNED_BYTE],
  };
  const maps = new Map<MapName, WebGLTexture>();
  /** Its own map, on its own unit, and how it is read between points. */
  function take(name: MapName, kind: Kind) {
    const at = maps.get(name) ?? gl.createTexture();
    maps.set(name, at);
    gl.activeTexture(gl.TEXTURE0 + UNITS[name]);
    gl.bindTexture(gl.TEXTURE_2D, at);
    const between = kind === 'exact4' ? gl.NEAREST : gl.LINEAR;
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, p, between);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  }

  // The shader can print a row of pictures too. This page has none in the
  // drawing, and it is never read, but it must be there to be bound.
  const row = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + UNITS.u_pics);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, row);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 1, 1, 1);

  let lost = false;
  let dpr = 1;
  const taken = (event: Event) => {
    event.preventDefault();
    lost = true;
    onlost();
  };
  canvas.addEventListener('webglcontextlost', taken);

  return {
    gl,
    scale: 1,
    get dpr() {
      return dpr;
    },
    get lost() {
      return lost;
    },
    size(wide, high) {
      dpr = Math.min(window.devicePixelRatio || 1, most) * this.scale;
      const w = Math.max(1, Math.round(wide * dpr));
      const h = Math.max(1, Math.round(high * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    },
    set(name, value, list = false) {
      const at = place(name);
      if (!at) return;
      if (typeof value === 'number') gl.uniform1f(at, value);
      else if (list || value.length === 4)
        gl.uniform4fv(at, value as Float32List);
      else if (value.length === 3) gl.uniform3fv(at, value as Float32List);
      else gl.uniform2fv(at, value as Float32List);
    },
    map(name, kind, w, h, numbers) {
      take(name, kind);
      const [inner, format, type] = KINDS[kind];
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, numbers);
    },
    photograph(image) {
      take('u_film', 'bytes4');
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        image
      );
    },
    draw() {
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    end() {
      canvas.removeEventListener('webglcontextlost', taken);
      lost = true;
      for (const map of maps.values()) gl.deleteTexture(map);
      gl.deleteTexture(row);
      gl.deleteProgram(program);
      giveBack();
    },
  };
}
