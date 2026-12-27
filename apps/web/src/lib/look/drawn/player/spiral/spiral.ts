/**
 * A recording draws the mark. The line winds out from the middle over the
 * whole length, glowing where it is now and cooling behind it.
 *
 * Thirty pictures a second while it plays. Paused, off the screen or behind
 * another tab, nothing runs: it draws one last picture and rests. With less
 * motion asked for it is drawn only when something has changed.
 */
import { clamp, mix } from '../../draw/pen';
import { drawsAgain } from '../../move/redraw';
import { alongAt, fieldOf } from './field';
import { pointAt } from './line';
import { SPIRAL_FRAG } from './spiral.frag';

const VERT =
  '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}';

/** The mark fills this much of the square it was traced in. */
const FILLS = 0.76;
const FRAME_MS = 30;

export interface Place {
  /** The canvas, in CSS pixels. */
  width: number;
  height: number;
  /** The mark in it: its middle, and how wide it is. */
  x: number;
  y: number;
  across: number;
  /** The words, which the rings are quiet behind: middle, and half the size. */
  words: readonly [number, number, number, number] | null;
}

export interface Spiral {
  /** How far the recording has got, 0 to 1, and whether it plays. */
  set(at: number, playing: boolean): void;
  place(where: Place): void;
  /** It is on the screen, or not. */
  see(seen: boolean): void;
  /** How far along the line a place on the canvas is; null when not on it. */
  at(x: number, y: number, reach: number): number | null;
  /** A bead where a press would take you. */
  hint(at: number | null): void;
  end(): void;
}

async function build(gl: WebGL2RenderingContext): Promise<WebGLProgram | null> {
  const soon = gl.getExtension('KHR_parallel_shader_compile');
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERT],
    [gl.FRAGMENT_SHADER, SPIRAL_FRAG],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  // Asked too soon, the page stands still until it is done.
  while (
    soon &&
    !gl.isContextLost() &&
    !gl.getProgramParameter(program, soon.COMPLETION_STATUS_KHR)
  ) {
    await new Promise((ok) => setTimeout(ok, 8));
  }
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Null where it cannot be drawn: the still line and a plain slider stand then. */
export async function drawSpiral(
  canvas: HTMLCanvasElement,
  { still, onlost }: { still: boolean; onlost: () => void }
): Promise<Spiral | null> {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) return null;
  // Its map is read between its places, and half numbers always can be.
  const program = await build(gl);
  if (!program) return null;
  gl.useProgram(program);

  const field = fieldOf();
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA16F,
    field.size,
    field.size,
    0,
    gl.RGBA,
    gl.FLOAT,
    field.map
  );
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const) {
    gl.texParameteri(gl.TEXTURE_2D, name, value);
  }

  const found = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!found.has(name)) found.set(name, gl.getUniformLocation(program, name));
    return found.get(name) ?? null;
  };
  gl.uniform1i(at('u_field'), 0);
  gl.uniform2f(at('u_eye'), ...field.eye);

  let frame = 0;
  let last = 0;
  let over = false;
  let seen = true;
  /** The mark on the canvas: its middle, and the square it stands in. */
  let mark: [number, number, number] | null = null;
  let time = 40;
  const goal = { at: 0, playing: false };
  const now = { at: -1, on: 0, whole: 0, hint: -1 };

  function draw(seconds: number) {
    if (!mark) return;
    const ease = (from: number, to: number, slow: number) =>
      still ? to : mix(from, to, 1 - Math.exp(-seconds / slow));
    now.on = ease(now.on, goal.playing ? 1 : 0, 0.7);
    now.whole = ease(now.whole, goal.at >= 1 ? 1 : 0, 1.4);
    now.at = now.at < 0 ? goal.at : ease(now.at, goal.at, 0.22);
    if (!still) time += seconds * (0.15 + 0.85 * now.on);
    const [x, y, square] = mark;
    const [px, py] = pointAt(now.at);
    const [ex, ey] = field.eye;
    // The box of 100 is 0.8 of the traced square (`./line`).
    const inSquare = (n: number) => (n / 100 - 0.5) * 0.8 + 0.5;
    gl?.uniform3f(at('u_mk'), x, y, square);
    gl?.uniform2f(
      at('u_now'),
      x + (inSquare(px) - ex) * square,
      y + (inSquare(py) - (1 - ey)) * square
    );
    gl?.uniform1f(at('u_time'), time);
    gl?.uniform1f(at('u_p'), now.at * 1.004);
    gl?.uniform1f(at('u_on'), now.on);
    gl?.uniform1f(at('u_whole'), now.whole);
    gl?.uniform1f(at('u_hint'), now.hint);
    gl?.uniform1f(at('u_breath'), (time / 10) % 1);
    gl?.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const moves = () =>
    !still &&
    (goal.playing ||
      now.on > 0.01 ||
      Math.abs(now.at - goal.at) > 0.0004 ||
      Math.abs(now.whole - (goal.at >= 1 ? 1 : 0)) > 0.01);

  function step(stamp: number) {
    frame = 0;
    if (over || !mark) return;
    if (stamp - last >= FRAME_MS) {
      const seconds = Math.min(0.1, (stamp - last) / 1000);
      last = stamp;
      draw(seconds);
      if (!moves()) return;
    }
    go();
  }
  function go() {
    if (frame || over || !seen || document.hidden) return;
    frame = requestAnimationFrame(step);
  }
  const back = () => {
    last = performance.now() - FRAME_MS;
    go();
  };

  // The page that leaves keeps it as it is (`../../move/still.ts`).
  drawsAgain(canvas, () => draw(0));
  document.addEventListener('visibilitychange', back);
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    over = true;
    onlost();
  });

  return {
    set(to, playing) {
      goal.at = clamp(to);
      goal.playing = playing;
      go();
    },
    place({ width, height, x, y, across, words }) {
      const small = innerWidth < 700;
      const dpr = Math.min(devicePixelRatio || 1, small ? 2 : 1.5);
      const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = Math.max(1, w);
        canvas.height = Math.max(1, h);
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
      gl.uniform2f(at('u_css'), width, height);
      gl.uniform1f(at('u_dpr'), dpr);
      gl.uniform4f(at('u_words'), ...(words ?? [-1e4, -1e4, 0, 0]));
      const square = across / FILLS;
      mark = [
        x + (field.eye[0] - 0.5) * square,
        y - (field.eye[1] - 0.5) * square,
        square,
      ];
      // At once: a canvas of another size is empty.
      if (!over) draw(0);
      back();
    },
    see(is) {
      seen = is;
      if (seen) back();
    },
    at(x, y, reach) {
      if (!mark) return null;
      const [mx, my, square] = mark;
      return alongAt(
        field,
        field.eye[0] + (x - mx) / square,
        field.eye[1] - (y - my) / square,
        (reach / square) * field.size
      );
    },
    hint(to) {
      now.hint = to ?? -1;
      go();
    },
    end() {
      over = true;
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', back);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
