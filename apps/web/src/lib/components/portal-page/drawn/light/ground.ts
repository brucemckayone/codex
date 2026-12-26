/** Paints the light with WebGL (`shader.ts`). */
import { fileFor, withBitmap } from '../bitmap';
import type { Rgb } from '../colour';
import { programOf, readyOf } from '../gl';
import type { LightColours } from './colours';
import { FRAG, VERT } from './shader';
import { type LightView, type Photograph, toneOf } from './view';

/** A photograph is kept this large each way, whatever its shape: which part of it is seen is decided when it is drawn. */
const KEPT = 1024;
/** What the shader is told where there is no picture, or no warmth. */
const NOTHING = [0, 0, 1, 1] as const;

interface Held extends Photograph {
  texture: WebGLTexture;
}

/** Null where there is no WebGL. Throws when its shaders do not compile. */
export function makeGround(
  canvas: HTMLCanvasElement,
  colours: LightColours
): LightView | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  const life = new AbortController();
  const { use, at } = readyOf(gl, programOf(gl, VERT, FRAG));
  use();
  const ramp = (name: string, colours: readonly Rgb[]) =>
    gl.uniform3fv(at(name), colours.flat());
  ramp('uBone', colours.bone);
  ramp('uRedden', colours.red);
  ramp('uCold', colours.cold);
  ramp('uOwn', colours.mine);
  ramp('uDusk', colours.dusk);
  ramp('uDawn', colours.dawn);
  gl.uniform1i(at('uPic0'), 0);
  gl.uniform1i(at('uPic1'), 1);

  /** A texture on the desk where new ones are made: the two that are drawn from are left alone. */
  const texture = (small: number): WebGLTexture => {
    const own = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, own);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return own;
  };
  const none = texture(gl.LINEAR);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array(4)
  );

  const pictures = new Map<string, Held | null>();
  let W = 1;
  let sharp = 1;
  return {
    size(width, high, dots) {
      W = width;
      sharp = dots;
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(high * sharp);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    picture(src, come) {
      if (pictures.has(src)) return;
      pictures.set(src, null);
      withBitmap(fileFor(src, canvas.width * 0.6), life.signal, (image) => {
        const square = document.createElement('canvas');
        square.width = square.height = KEPT;
        const g = square.getContext('2d');
        if (!g) return;
        g.imageSmoothingQuality = 'high';
        g.drawImage(image, 0, 0, KEPT, KEPT);
        const own = texture(gl.LINEAR_MIPMAP_LINEAR);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          square
        );
        gl.generateMipmap(gl.TEXTURE_2D);
        pictures.set(src, {
          texture: own,
          width: image.width,
          height: image.height,
          since: performance.now(),
          ...toneOf(image),
        });
      }).then(come, () => {
        // The light is there without it.
      });
    },
    known: (src) => pictures.get(src) ?? null,
    draw({ sky, lit, reach, paper, pictures: seen, own }) {
      const one = (name: string, v: number) => gl.uniform1f(at(name), v);
      one('uDay', sky.day * sharp);
      one('uMorn', sky.morn * sharp);
      one('uFall', sky.fall);
      one('uSize', sky.near * W * sharp);
      gl.uniform4f(
        at('uTime'),
        sky.late,
        sky.span * W * sharp,
        sky.dawn,
        sky.span2 * W * sharp
      );
      one('uRed', sky.red);
      one('uChill', sky.chill);
      one('uFull', sky.full);
      one('uReach', reach * sharp);
      gl.uniform2f(at('uView'), canvas.width, canvas.height);
      gl.uniform2f(at('uPaper'), sharp, paper * sharp);
      gl.uniform2f(at('uLit'), ...lit);
      const two = [seen[0], seen[1]].map((hung) => {
        const held = hung && pictures.get(hung.src);
        return held ? { hung, held } : null;
      });
      const each = (
        name: string,
        of: (one: NonNullable<(typeof two)[number]>) => readonly number[]
      ) =>
        gl.uniform4fv(
          at(name),
          two.flatMap((one) => (one ? of(one) : NOTHING))
        );
      each('uAt', ({ hung: { x, y, w, h } }) =>
        [x, y, w, h].map((v) => v * sharp)
      );
      each('uCut', ({ hung }) => hung.cut);
      gl.uniform4fv(
        at('uTone'),
        two.flatMap((one) =>
          one
            ? [
                one.held.lo,
                one.held.range,
                one.held.even * one.hung.gain,
                one.hung.there,
              ]
            : [0, 1, 0, 0]
        )
      );
      gl.uniform1fv(
        at('uIn'),
        two.map((one) => one?.hung.coming ?? 0)
      );
      two.forEach((one, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, one?.held.texture ?? none);
      });
      const warm = [own[0], own[1]];
      gl.uniform4fv(
        at('uMine'),
        warm.flatMap((k) =>
          k ? [k.x0, k.x1, k.y, k.reach].map((v) => v * sharp) : NOTHING
        )
      );
      gl.uniform1fv(
        at('uWarm'),
        warm.map((k) => k?.a ?? 0)
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() {
      life.abort();
    },
  };
}
