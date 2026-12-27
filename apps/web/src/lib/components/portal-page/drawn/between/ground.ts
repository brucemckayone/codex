/** Paints the slabs, and the stone in each gap, with WebGL (`shader.ts`). */
import { withBitmap } from '../bitmap';
import { coded } from '../colour';
import { programOf, readyOf } from '../gl';
import { type BetweenColours, hourOf } from './colours';
import { FRAG, STONE_FRAG, STONE_VERT, VERT } from './shader';
import type { Seen, Shape } from './slabs';
import type { BetweenView, Frame, Painted } from './view';

/** How near and how far is drawn, in the eye's own distances. */
const NEAR = 0.04;
const FAR = 60;
/** Two points to a row, so many rows to a shape, so many shapes. */
const ROOM = 2 * 124 * 12;
/** A photograph is kept this large each way, whatever its shape. */
const KEPT = 768;
/** The practices' own light is told in so many places at most. */
const PLACES = 14;

interface Held {
  texture: WebGLTexture;
  /** Its width over its height. */
  wide: number;
  since: number;
}

/** Null where there is no WebGL. Throws when its shaders do not compile. */
export function makeGround(
  canvas: HTMLCanvasElement,
  colours: BetweenColours
): BetweenView | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    depth: true,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  const life = new AbortController();
  const made = [
    programOf(gl, VERT, FRAG),
    programOf(gl, STONE_VERT, STONE_FRAG),
  ];
  const [slab, stone] = made.map((program) => readyOf(gl, program));
  slab.use();
  const { at } = slab;
  gl.uniform3fv(at('u_face'), colours.face);
  gl.uniform3fv(at('u_deep'), colours.deep);
  gl.uniform3fv(at('u_warm'), colours.warm);
  gl.uniform3fv(at('u_duo'), colours.duo);
  gl.uniform3fv(at('u_day'), colours.day.flat());
  gl.uniform1i(at('u_pic'), 0);

  const data = new Float32Array(8 * ROOM);
  const own = gl.createVertexArray();
  const none = gl.createVertexArray();
  gl.bindVertexArray(own);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (const [name, from] of [
    ['a_at', 0],
    ['a_on', 16],
  ] as const) {
    const place = gl.getAttribLocation(made[0], name);
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, 4, gl.FLOAT, false, 32, from);
  }
  gl.enable(gl.DEPTH_TEST);
  // Two slabs can leave a hair between them. It is as pale as they are, not black.
  gl.clearColor(...coded(colours.face), 1);
  const pictures = new Map<string, Held | null>();

  /** Writes a shape's points, and says how many. */
  function write(shape: Shape, from: number, frame: Frame, depth: Depth) {
    let i = from;
    const { W, H, L } = frame;
    const put = ([x, y, z]: Seen, a: number, b: number, c = 0, d = 0) => {
      if (i >= ROOM) return;
      data.set(
        [
          (x / W) * 2 - z,
          z - (y / L) * 2,
          z * depth.a + depth.b,
          z,
          a,
          b,
          c,
          d,
        ],
        i * 8
      );
      i++;
    };
    if (shape.kind === 'face')
      for (const { v, a, b, reach, A, B } of shape.rows) {
        put(A, a / H, v / H, a / H, reach / H);
        put(B, b / H, v / H, a / H, reach / H);
      }
    else if (shape.kind === 'cut')
      for (const { v, k, FL, FR, BL, BR } of shape.rows) {
        put(shape.side < 0 ? FL : FR, 0, v / H, k);
        put(shape.side < 0 ? BL : BR, 1, v / H, k);
      }
    else if (shape.kind === 'light')
      for (const { v, BL, BR } of shape.rows) {
        put(BL, -1, v / H);
        put(BR, 1, v / H);
      }
    return i - from;
  }
  function drawSlab(
    { shape, skin, before, hue, power }: Painted,
    { W, H }: Frame,
    seen: (src: string) => number
  ): void {
    const one = (name: string, v: number) => gl?.uniform1f(at(name), v);
    const g = shape.left?.g;
    const face = shape.kind === 'face';
    const side = shape.kind === 'cut' ? shape.side : 0;
    const kinds = { face: 0, cut: 1, light: 2, stone: 3 };
    gl?.uniform1i(at('u_kind'), kinds[shape.kind]);
    one('u_side', side);
    one('u_tone', side < 0 ? before.tone : skin.tone);
    one('u_seed', shape.slab * 7.3);
    one('u_power', power);
    one('u_full', skin.full ?? 0);
    one('u_hue', hue);
    one('u_turn', skin.turn ? 1 : 0);
    one('u_wide', W / H);
    const lit = face ? skin.lit : undefined;
    gl?.uniform1i(at('u_ln'), lit ? Math.min(PLACES, lit.at.length) : 0);
    if (lit) {
      gl?.uniform4f(
        at('u_lk'),
        lit.way,
        (lit.start ?? 0) / H,
        lit.hue,
        lit.power
      );
      gl?.uniform2fv(
        at('u_lp'),
        lit.at
          .slice(0, PLACES)
          .flat()
          .map((v) => v / H)
      );
    }
    const held = face && skin.picture ? pictures.get(skin.picture) : null;
    if (held && skin.picture) {
      gl?.bindTexture(gl.TEXTURE_2D, held.texture);
      const space = skin.wide
        ? skin.wide / H
        : Math.min(skin.space ?? (g?.reach ?? 0) / H, held.wide);
      const strong = seen(skin.picture) * (skin.strong ?? 0.8);
      gl?.uniform4f(
        at('u_view'),
        strong,
        held.wide,
        space,
        skin.turn ? 0.5 : 0
      );
      const [from, over] = skin.fade ?? [0, 0];
      gl?.uniform2f(at('u_fade'), from / H, over / H);
    } else gl?.uniform4f(at('u_view'), 0, 1, 1, 0);
    const cast = (face && skin.cast) || [];
    gl?.uniform1i(at('u_cn'), cast.length);
    if (cast.length)
      gl?.uniform4fv(
        at('u_ca'),
        cast.flat().map((v) => v / H)
      );
    const hold = g?.hold;
    const caught = hold && !hold.free;
    gl?.uniform4f(
      at('u_hold'),
      caught ? (hold.v ?? 0) / H : 0,
      caught ? hold.r / H : 0,
      // One that lies loose throws none here: the shader divides by its size.
      face && caught ? (hold.shade ?? 0) : 0,
      0
    );
  }
  function drawStone(
    { shape, skin, before, hue, power }: Painted,
    { W, L, F, vx, turned }: Frame,
    depth: Depth
  ): void {
    if (!gl || shape.kind !== 'stone') return;
    const [X, Y, z] = shape.at;
    if (z < 0.15 * F) return;
    const k = F / z;
    const [x, y] = [X / z, Y / z];
    const { hold } = shape;
    const r = hold.r * k;
    if (x < -2 * r || x > W + 2 * r) return;
    const own = stone.at;
    const one = (name: string, v: number) => gl.uniform1f(own(name), v);
    const aside = Math.atan2(x - vx, F);
    const room = (before.tone + (skin.shines ?? skin.tone)) / 2;
    const light = hold.free
      ? { back: 0.9, key: 1.15, all: 0.5 }
      : {
          back: 1.4 + 1.6 * power,
          key: 0.34 * power + 1.4 * room,
          all: 0.075 + 0.85 * room,
        };
    gl.uniform2f(own('u_mid'), (x / W) * 2 - 1, 1 - (y / L) * 2);
    gl.uniform2f(own('u_half'), (r / W) * 2, (r / L) * 2);
    gl.uniform4f(own('u_z'), z, hold.r, depth.a, depth.b);
    one('u_w', hold.w);
    one('u_roll', hold.roll ?? 0);
    one('u_low', hold.low ? 1 : 0);
    one('u_lie', hold.free ? 1 : 0);
    one('u_yaw', hold.yaw + (turned - shape.face) + aside);
    one(
      'u_side',
      Math.tan(Math.max(-1, Math.min(1, shape.face - turned - aside)))
    );
    one('u_px', L / canvas.height / r);
    one('u_seen', 1);
    const { face, day } = colours;
    gl.uniform3fv(
      own('u_back'),
      hourOf(day, hue * 0.4).map((v) => v * light.back)
    );
    gl.uniform3fv(
      own('u_key'),
      hourOf(day, hue).map((v, i) => v * face[i] * light.key)
    );
    gl.uniform3fv(
      own('u_amb'),
      face.map((v) => v * light.all)
    );
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  return {
    size(width, high, sharp) {
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(high * sharp);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    picture(src, come) {
      if (pictures.has(src)) return;
      pictures.set(src, null);
      withBitmap(src, life.signal, (image) => {
        const square = document.createElement('canvas');
        square.width = square.height = KEPT;
        const g = square.getContext('2d');
        if (!g) return;
        g.imageSmoothingQuality = 'high';
        g.drawImage(image, 0, 0, KEPT, KEPT);
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          square
        );
        gl.generateMipmap(gl.TEXTURE_2D);
        for (const [name, value] of [
          [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
          [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT],
          [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        ])
          gl.texParameteri(gl.TEXTURE_2D, name, value);
        pictures.set(src, {
          texture,
          wide: image.width / image.height,
          since: performance.now(),
        });
      }).then(come, () => {
        // The slab is there without it.
      });
    },
    since: (src) => pictures.get(src)?.since ?? null,
    draw(all, frame, seen) {
      const near = NEAR * frame.F;
      const far = FAR * frame.F;
      const depth: Depth = {
        a: (far + near) / (far - near),
        b: (-2 * far * near) / (far - near),
      };
      const flat = all.filter(({ shape }) => shape.kind !== 'stone');
      let used = 0;
      const parts = flat.map((one) => {
        const from = used;
        const count = write(one.shape, from, frame, depth);
        used += count;
        return { one, from, count };
      });
      slab.use();
      gl.bindVertexArray(own);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, used * 8);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      for (const { one, from, count } of parts) {
        drawSlab(one, frame, seen);
        gl.drawArrays(gl.TRIANGLE_STRIP, from, count);
      }
      const stones = all.filter(({ shape }) => shape.kind === 'stone');
      if (!stones.length) return;
      stone.use();
      gl.bindVertexArray(none);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      for (const one of stones) drawStone(one, frame, depth);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
    destroy() {
      life.abort();
    },
  };
}
/** From how far away a point is to how deep it lies. */
interface Depth {
  a: number;
  b: number;
}
