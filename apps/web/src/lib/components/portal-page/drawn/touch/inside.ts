/**
 * Paints what comes through the wall, with WebGL. The wall itself is the
 * page's background; this canvas lies on it and under every word. The shaders
 * and what each is for are in `shaders.ts`.
 *
 * The light is the light of the place behind, and nothing else. The place is
 * the page's own: mist, leaves on the ground, and the tree. A creator's
 * pictures lie in it.
 */
import { withBitmap } from '../bitmap';
import { hex, lum, type Rgb } from '../colour';
import type { TouchColours } from './colours';
import { BAKE, COUNT, LIVE, MOVED, STONE, VERT } from './shaders';
import {
  ART,
  lie,
  type Picture,
  type Shown,
  STEPS,
  type Stone,
  type TouchView,
} from './view';

/** A piece of stone: how tall, and how much of its neighbours it also holds. */
const TALL = 320;
const OVER = 2;
/** How much further than the screen a level opening's stone is kept ready. */
const SLACK = 320;
const ROCK = 1024;

/** Where each thing the shaders read is kept. */
const UNIT = {
  u_pic: 0,
  u_pieces: 1,
  u_course: 2,
  u_rock: 3,
  u_tree: 4,
  u_others: 5,
  u_ground: 6,
} as const;

interface Held extends Picture {
  texture: WebGLTexture;
  /** How much light it needs to sit beside the others. */
  exposure: number;
}

interface Program {
  use: () => void;
  at: (name: string) => WebGLUniformLocation | null;
}

function programOf(gl: WebGL2RenderingContext, fragment: string) {
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, VERT],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind);
    if (!shader) throw new Error('No shader could be made');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}
/** Asked only once every program is on its way, so the browser compiles them side by side. */
function readyOf(gl: WebGL2RenderingContext, program: WebGLProgram): Program {
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = (gl.getAttachedShaders(program) ?? []).map((shader) =>
      gl.getShaderInfoLog(shader)
    );
    throw new Error(gl.getProgramInfoLog(program) || logs.join(' '));
  }
  const places = new Map<string, WebGLUniformLocation | null>();
  return {
    use: () => gl.useProgram(program),
    at: (name) => {
      let place = places.get(name);
      if (place === undefined) {
        place = gl.getUniformLocation(program, name);
        places.set(name, place);
      }
      return place;
    },
  };
}

/** The middle brightness of a picture, so a bright one and a dark one sit in the same light. */
function meter(image: ImageBitmap): number {
  const small = document.createElement('canvas');
  small.width = small.height = 48;
  const g = small.getContext('2d', { willReadFrequently: true });
  if (!g) return 1;
  g.drawImage(image, 0, 0, 48, 48);
  const d = g.getImageData(0, 0, 48, 48).data;
  const light = (v: number | undefined) => ((v ?? 0) / 255) ** 2.2;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4)
    sum += Math.log(
      lum([light(d[i]), light(d[i + 1]), light(d[i + 2])]) + 0.004
    );
  return Math.min(4, Math.max(0.16, 0.085 / Math.exp(sum / 2304)));
}

const quiet = (): Promise<unknown> =>
  new Promise((ok) => {
    if ('requestIdleCallback' in window)
      requestIdleCallback(ok, { timeout: 500 });
    else setTimeout(ok, 40);
  });

/** Null where there is no WebGL 2. Throws when the shaders will not compile. */
export function makeInside(
  canvas: HTMLCanvasElement,
  colours: TouchColours
): TouchView | null {
  const context = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    powerPreference: 'high-performance',
  });
  if (!context) return null;
  const gl = context;
  gl.bindVertexArray(gl.createVertexArray());
  const made = [STONE, BAKE, MOVED, LIVE].map((source) =>
    programOf(gl, source)
  );
  const [stoneP, bakeP, movedP, liveP] = made.map((p) => readyOf(gl, p)) as [
    Program,
    Program,
    Program,
    Program,
  ];

  const settings = (
    kind: number,
    all: readonly (readonly [number, number])[]
  ) => {
    for (const [name, value] of all) gl.texParameteri(kind, name, value);
  };
  /** A texture with smaller copies of itself, mirrored past its edges unless told otherwise. */
  function textureOf(
    source: ImageBitmap | null,
    wrap: number = gl.MIRRORED_REPEAT,
    dark = 20
  ): WebGLTexture {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    settings(gl.TEXTURE_2D, [
      [gl.TEXTURE_WRAP_S, wrap],
      [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    ]);
    if (source)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        source
      );
    else
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([dark, dark, dark, 255])
      );
    gl.generateMipmap(gl.TEXTURE_2D);
    return texture;
  }
  const hold = (
    unit: number,
    texture: WebGLTexture | null,
    kind: number = gl.TEXTURE_2D
  ) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(kind, texture);
    gl.activeTexture(gl.TEXTURE0);
  };

  // The stone, once.
  const rock = gl.createTexture();
  const rockDesk = gl.createFramebuffer();
  const desk = gl.createFramebuffer();
  gl.activeTexture(gl.TEXTURE0 + UNIT.u_rock);
  gl.bindTexture(gl.TEXTURE_2D, rock);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    ROCK,
    ROCK,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, rockDesk);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    rock,
    0
  );
  gl.viewport(0, 0, ROCK, ROCK);
  stoneP.use();
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  settings(gl.TEXTURE_2D, [
    [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT],
    [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT],
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
  ]);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const inks: readonly (readonly [string, Rgb])[] = [
    ['u_low', colours.low],
    ['u_mid', colours.mid],
    ['u_high', colours.high],
    ['u_leaf', colours.leaf],
    ['u_clay', colours.clay],
    ['u_drawn', colours.drawn],
    ['u_full', colours.full],
    ['u_l0', colours.lights[0]],
    ['u_l1', colours.lights[1]],
    ['u_l2', colours.lights[2]],
  ];
  for (const p of [bakeP, movedP, liveP]) {
    p.use();
    for (const [name, unit] of Object.entries(UNIT))
      gl.uniform1i(p.at(name), unit);
    gl.uniform1f(p.at('u_paper'), lum(colours.paper));
    for (const [name, ink] of inks) gl.uniform3f(p.at(name), ...ink);
  }
  gl.activeTexture(gl.TEXTURE0);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // The first opening's sides, as a table: where they are, more about them, and how far each has moved.
  hold(UNIT.u_course, gl.createTexture());
  gl.activeTexture(gl.TEXTURE0 + UNIT.u_course);
  settings(gl.TEXTURE_2D, [
    [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
    [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
  ]);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA32F,
    STEPS,
    3,
    0,
    gl.RGBA,
    gl.FLOAT,
    null
  );
  gl.activeTexture(gl.TEXTURE0);
  const table = (row: number, rows: number, data: Float32Array) => {
    gl.activeTexture(gl.TEXTURE0 + UNIT.u_course);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      row,
      STEPS,
      rows,
      gl.RGBA,
      gl.FLOAT,
      data
    );
    gl.activeTexture(gl.TEXTURE0);
  };

  const none = textureOf(null);
  const pictures = new Map<string, Held>();
  for (const unit of [UNIT.u_tree, UNIT.u_others, UNIT.u_ground])
    hold(unit, textureOf(null, gl.MIRRORED_REPEAT, 0));

  let sharp = 1;
  let H = 0;
  let W = 0;
  let deep = 1;
  /** Over when this is let go: what is still on its way is not waited for. */
  const life = new AbortController();
  let queue: Promise<void> = Promise.resolve();
  let span: readonly [number, number] = [0, 1];
  const faces: string[] = [];

  /* The pieces. There is room for a fixed number, and the one that was used longest ago makes way. */
  let store: WebGLTexture | null = null;
  let room = 0;
  let fine = 1;
  let used: { key: string; at: number }[] = [];
  let where = new Map<string, number>();
  let tick = 0;
  let before = 0;

  function shape(p: Program, o: Stone): void {
    gl.uniform4f(p.at('u_o'), o.l, o.t, o.r, o.b);
    gl.uniform4f(p.at('u_m'), o.amp, o.wave, o.seed, o.round ?? 0);
    gl.uniform4f(p.at('u_e'), o.ex, o.ey, o.thick, o.bow ?? 0);
    gl.uniform1i(p.at('u_side'), o.side ? 1 : o.upright && !o.level ? 2 : 0);
    gl.uniform3f(p.at('u_st'), span[0], span[1], STEPS);
    gl.uniform1f(p.at('u_deep'), deep);
    gl.uniform1f(p.at('u_dpr'), sharp);
  }

  /** Draws one piece of an opening's stone, unless it is there. early: only into room nobody is using now. */
  function bake(o: Stone, i: number, early = false): 0 | 1 {
    const key = `${o.id}:${i}`;
    const there = where.get(key);
    const kept = there === undefined ? undefined : used[there];
    if (kept) {
      kept.at = ++tick;
      return 0;
    }
    let k = used.length;
    if (k >= room) {
      k = used.reduce(
        (oldest, piece, j) => (piece.at < (used[oldest]?.at ?? 0) ? j : oldest),
        0
      );
      const oldest = used[k];
      if (!oldest || (early && oldest.at > before)) return 0;
      where.delete(oldest.key);
    }
    used[k] = { key, at: ++tick };
    where.set(key, k);
    gl.bindFramebuffer(gl.FRAMEBUFFER, desk);
    gl.framebufferTextureLayer(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      store,
      0,
      k
    );
    gl.viewport(
      0,
      0,
      Math.round(W * fine),
      Math.round((TALL + 2 * OVER) * fine)
    );
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    bakeP.use();
    shape(bakeP, o);
    gl.uniform1f(bakeP.at('u_dpr'), fine);
    gl.uniform4f(bakeP.at('u_give'), 0, 1, 0, 0);
    gl.uniform2f(bakeP.at('u_piece'), i * TALL - OVER, fine);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return 1;
  }

  /** What of the canvas this opening can touch, in its own pixels from its foot: left, bottom, width, height. Null for none. */
  function cutOf(o: Shown, y: number) {
    const m = o.amp * 2.6 + (o.bow ?? 0) + (o.give?.[2] ?? 0) * 1.3 + 4;
    // The light on the ground fades out this far past the ends of its line (`ends` in LIVE).
    const past = o.ground ? 60 : 0;
    const lit = o.ground
      ? o.ground >= 1
        ? H * 2
        : o.b + 54 + 3.3 * Math.min(40, o.b - o.t) + m - y
      : o.b + m - y;
    const x0 = Math.max(
      0,
      Math.floor((o.side ? 0 : o.l + (o.dx ?? 0) - m - past) * sharp)
    );
    const x1 = Math.min(
      canvas.width,
      Math.ceil((o.side ? W : o.r + m + past) * sharp)
    );
    const y0 = Math.max(0, Math.floor((H - lit) * sharp));
    const y1 = Math.min(
      canvas.height,
      Math.ceil((H - (o.t - m * (o.stretch ?? 1) - y)) * sharp)
    );
    return x1 > x0 && y1 > y0 ? ([x0, y0, x1 - x0, y1 - y0] as const) : null;
  }

  function paint(o: Shown, y: number): void {
    const cut = cutOf(o, y);
    if (!cut) return;
    const p = o.live ? liveP : movedP;
    gl.scissor(...cut);
    p.use();
    shape(p, o);
    const picture = o.pic?.ready ? (o.pic as Held) : null;
    gl.bindTexture(gl.TEXTURE_2D, picture?.texture ?? none);
    gl.uniform4f(p.at('u_rp'), ...((picture && o.lies) || [0, 0, 1, 1]));
    gl.uniform2f(
      p.at('u_kp'),
      (picture?.exposure ?? 1) * (o.lifted ?? 1),
      0.45
    );
    gl.uniform4f(p.at('u_mix'), picture ? (o.much ?? 1) : 0, 0, 0, o.light);
    gl.uniform4f(p.at('u_see'), ...(o.see ?? [0, 0, 1, 1]));
    gl.uniform3f(
      p.at('u_soft'),
      ...((picture && o.see && o.soft) || [0, 0, 0])
    );
    gl.uniform2f(p.at('u_past'), ...(o.past ?? [0, -1e6]));
    gl.uniform1f(p.at('u_only'), o.only ? 1 : 0);
    gl.uniform1f(p.at('u_free'), o.free ?? 0);
    gl.uniform4f(p.at('u_t'), ...o.tree);
    gl.uniform4f(p.at('u_air'), ...o.air);
    gl.uniform4f(p.at('u_lay'), o.haze, o.veil ?? 0, o.dawn ?? 0, o.day ?? 0);
    if (o.give)
      gl.uniform4f(
        p.at('u_give'),
        o.give[0],
        o.give[1],
        o.give[2],
        o.gside ?? 0
      );
    else gl.uniform4f(p.at('u_give'), 0, 1, 0, 0);
    if (o.live) gl.uniform1f(p.at('u_ground_'), o.ground ?? 0);
    else {
      const first = Math.floor((y - 600) / TALL);
      gl.uniform4f(p.at('u_cut'), W, TALL, OVER, first);
      gl.uniform1iv(
        p.at('u_layer[0]'),
        Int32Array.from(
          { length: COUNT },
          (_, k) => where.get(`${o.id}:${first + k}`) ?? -1
        )
      );
      gl.uniform2f(p.at('u_move'), o.dx ?? 0, o.stretch ?? 1);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Decoded away from the page's own thread, in its quiet moments, so a picture arriving never holds up a frame. */
  const fetchPicture = (url: string, into: Held): Promise<void> =>
    withBitmap(url, life.signal, async (whole, data) => {
      const small: ImageBitmap[] = [];
      const cut = async (options: ImageBitmapOptions) => {
        const image = await createImageBitmap(data, options);
        small.push(image);
        return image;
      };
      try {
        const most = W > 760 ? 1440 : 1000;
        const tiny = await cut({ resizeWidth: 48, resizeHeight: 48 });
        const image =
          whole.width > most
            ? await cut({ resizeWidth: most, resizeQuality: 'high' })
            : whole;
        await quiet();
        const exposure = meter(tiny);
        await quiet();
        life.signal.throwIfAborted();
        Object.assign(into, {
          texture: textureOf(image),
          exposure,
          shape: image.width / image.height,
          ready: true,
          since: performance.now(),
        });
      } finally {
        for (const image of small) image.close();
      }
    });

  return {
    async grow(tell) {
      for (const [unit, url, wrap] of [
        [UNIT.u_tree, ART.tree, gl.CLAMP_TO_EDGE],
        [UNIT.u_ground, ART.ground, gl.REPEAT],
        [UNIT.u_others, ART.others, gl.REPEAT],
      ] as const) {
        await withBitmap(url, life.signal, (image) =>
          hold(unit, textureOf(image, wrap))
        );
      }
      tell();
    },
    size(width, height, ratio) {
      H = height;
      W = width;
      sharp = ratio;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      fine = Math.min(ratio, width > 760 ? 1.25 : 2);
      room = Math.ceil(height / TALL) + 14;
      if (store) gl.deleteTexture(store);
      store = gl.createTexture();
      hold(UNIT.u_pieces, store, gl.TEXTURE_2D_ARRAY);
      gl.activeTexture(gl.TEXTURE0 + UNIT.u_pieces);
      gl.texStorage3D(
        gl.TEXTURE_2D_ARRAY,
        1,
        gl.RGBA8,
        Math.round(width * fine),
        Math.round((TALL + 2 * OVER) * fine),
        room
      );
      settings(gl.TEXTURE_2D_ARRAY, [
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      ]);
      gl.activeTexture(gl.TEXTURE0);
      this.forget();
    },
    forget() {
      used = [];
      where = new Map();
    },
    get(url, tell) {
      const known = pictures.get(url);
      if (known) return known;
      const held: Held = {
        texture: none,
        exposure: 1,
        shape: 1.5,
        ready: false,
        since: 0,
      };
      pictures.set(url, held);
      // One at a time. A picture that does not come is left out: the place stands without it.
      queue = queue.then(async () => {
        if (life.signal.aborted) return;
        await fetchPicture(url, held).then(tell, () => {});
      });
      return held;
    },
    lie,
    course(data, top, tall, depth) {
      span = [top, tall];
      deep = depth;
      table(0, 2, data);
    },
    shift: (data) => table(2, 1, data),
    /**
     * The stone as two pictures the page can wear: the grain, and broad
     * weather marks over it. Both are very faint, so words stay easy to read,
     * and both meet themselves at the edges without being mirrored.
     */
    async face() {
      const pixels = new Uint8Array(ROCK * ROCK * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, rockDesk);
      gl.readPixels(0, 0, ROCK, ROCK, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const urls = await stoneFaces(pixels, colours);
      if (!urls) return '';
      faces.push(...urls.all);
      if (life.signal.aborted) {
        for (const url of faces) URL.revokeObjectURL(url);
        return '';
      }
      return urls.css;
    },
    ahead(list, y0, y1, most) {
      let n = 0;
      for (const o of list)
        for (const [a, b] of o.bands) {
          const last = Math.floor(Math.min(y1, b) / TALL);
          for (
            let i = Math.floor(Math.max(y0, a) / TALL);
            i <= last && n < most;
            i++
          )
            n += bake(o, i, true);
        }
      return n;
    },
    draw({ open, time, y, wall }) {
      let drew = 0;
      before = tick;
      for (const o of open) {
        if (o.live) continue;
        const slack = o.level ? SLACK : 8;
        for (const [a, b] of o.bands) {
          const last = Math.floor(Math.min(y + H + slack, b) / TALL);
          for (
            let i = Math.floor(Math.max(y - slack, a) / TALL);
            i <= last;
            i++
          )
            drew += bake(o, i);
        }
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.enable(gl.SCISSOR_TEST);
      for (const p of [movedP, liveP]) {
        p.use();
        gl.uniform1f(p.at('u_time'), time);
        gl.uniform1f(p.at('u_y0'), y);
        gl.uniform2f(p.at('u_size'), W, H);
        gl.uniform3f(p.at('u_w0'), ...wall[0]);
        gl.uniform3f(p.at('u_w1'), ...wall[1]);
      }
      for (const o of open) paint(o, y);
      return drew;
    },
    destroy() {
      life.abort();
      for (const url of faces) URL.revokeObjectURL(url);
    },
  };
}

/** The stone's two pictures, from its own pixels. Null when the browser would not make one. */
async function stoneFaces(
  pixels: Uint8Array,
  colours: TouchColours
): Promise<{ css: string; all: string[] } | null> {
  const eight = (c: Rgb): number[] =>
    [1, 3, 5].map((i) => Number.parseInt(hex(c).slice(i, i + 2), 16));
  const pale = eight(colours.paper);
  const dark = eight(colours.wall(1)).map((v) => v >> 1);
  const paint = async (
    n: number,
    most: number,
    how: (x: number, y: number) => number
  ): Promise<string | null> => {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d');
    if (!g) return null;
    const d = g.createImageData(n, n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const k = how(x, y);
        d.data.set(
          k > 0
            ? [...pale, Math.min(most, k)]
            : [...dark, Math.min(70, -k * 1.9)],
          (y * n + x) * 4
        );
      }
    g.putImageData(d, 0, 0);
    const blob = await new Promise<Blob | null>((ok) =>
      c.toBlob(ok, 'image/webp', 0.75)
    );
    return blob && URL.createObjectURL(blob);
  };
  const N = 432;
  const seam = 80;
  const raw = (x: number, y: number) =>
    (pixels[(y * 2 * ROCK + x * 2) * 4 + 2] ?? 0) / 255;
  const ramp = (a: number) => {
    const k = Math.min(1, a / seam);
    return k * k * (3 - 2 * k);
  };
  const height = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = ramp(x);
      const v = ramp(y);
      const a = raw(x, y);
      const b = u < 1 ? raw(x + N, y) : a;
      const c = v < 1 ? raw(x, y + N) : a;
      const d = u < 1 && v < 1 ? raw(x + N, y + N) : u < 1 ? b : c;
      height[y * N + x] =
        (a * u + (u < 1 ? b : a) * (1 - u)) * v +
        (c * u + (v < 1 && u < 1 ? d : c) * (1 - u)) * (1 - v);
    }
  const at = (x: number, y: number) =>
    height[((y + N) % N) * N + ((x + N) % N)] ?? 0;
  const grain = await paint(
    N,
    24,
    (x, y) => 205 * (at(x, y) - at(x, y - 1)) + 120 * (at(x, y) - at(x - 1, y))
  );
  const B = 330;
  const turn = 6.28319 / B;
  const marks = [
    [1, 2, 0.4, 1],
    [2, -3, 2.1, 0.75],
    [3, 1, 4.0, 0.6],
    [-1, 5, 1.2, 0.5],
    [4, -4, 5.3, 0.42],
    [2, 7, 3.3, 0.36],
    [6, 3, 0.9, 0.3],
    [5, -8, 2.7, 0.24],
  ] as const;
  const broad = await paint(
    B,
    0,
    (x, y) =>
      6.5 *
      (marks.reduce(
        (sum, [u, v, f, k]) => sum + k * Math.sin(turn * (u * x + v * y) + f),
        0
      ) -
        0.5)
  );
  const all = [grain, broad].filter((url) => url !== null);
  return grain && broad
    ? {
        css: `url(${broad}) 0 0/1320px 1320px,url(${grain}) 0 0/${N}px ${N}px,`,
        all,
      }
    : null;
}
