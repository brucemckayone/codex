/**
 * Draws the horizon into a box, once, for the hour it is: the sun comes up
 * over a few seconds the first time in a visit, and then NOTHING RUNS (no
 * frame loop is left behind). Coming back, it is simply there. With less
 * movement asked for it is drawn as it ends. With no WebGL2 it draws nothing
 * and the box keeps its still line.
 *
 * After signing in the sun has come up already, on the page before, and is
 * brought here (`bringTheSun`): it stands where it was left, and the day runs
 * on from there to the hour it is.
 */
import MARK_URL from '../art/mark-288.webp?url';
import { clamp, mix } from '../draw/pen';
import { drawsAgain } from '../move/redraw';
import { HORIZON_FRAG } from './horizon.frag';
import { between, JUST_UP, type Light, lightAt, sunIn } from './hour';

/** The whole box, from the vertex's own number: no buffer to bind. */
const VERT =
  '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}';

/** How long the sun takes to rise, and when the water has come to rest. */
const RISE_MS = 3000;
const REST_MS = 5200;
/** Brought here, how long the day runs on to the hour it is. */
const ON_MS = 3600;

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeBoth = (t: number) => t * t * (3 - 2 * t);

interface Drawing {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  at: (name: string) => WebGLUniformLocation | null;
}

function build(
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement
): Drawing | null {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERT],
    [gl.FRAGMENT_SHADER, HORIZON_FRAG],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const found = new Map<string, WebGLUniformLocation | null>();
  return {
    canvas,
    gl,
    at(name) {
      if (!found.has(name)) {
        found.set(name, gl.getUniformLocation(program, name));
      }
      return found.get(name) ?? null;
    },
  };
}

/** The mark, for the sun's face and the moon. Without it they are plain. */
async function loadMark(gl: WebGL2RenderingContext): Promise<void> {
  const image = new Image();
  image.src = MARK_URL;
  await image.decode().catch(() => {});
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  if (image.naturalWidth) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR
    );
  }
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
    gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
  }
}

/** One drawing for the whole visit: moving away and back makes no new context. */
let kept: Drawing | null = null;
let risen = false;

async function drawing(): Promise<Drawing | null> {
  if (kept) return kept;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'low-power',
  });
  const made = gl && build(gl, canvas);
  if (!made) return null;
  await loadMark(made.gl);
  canvas.addEventListener('webglcontextlost', () => {
    kept = null;
    canvas.remove();
  });
  kept = made;
  return made;
}

/** A colour as three numbers from 0 to 1, from any CSS colour. */
function rgb(colour: string): [number, number, number] {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return [0, 0, 0];
  context.fillStyle = colour;
  const hex = context.fillStyle;
  const part = (i: number) => Number.parseInt(hex.slice(i, i + 2), 16) / 255;
  return [part(1), part(3), part(5)];
}

/** Where the sun is to be left, for whoever brings it: in the window's pixels. */
export interface Landing {
  sun: { x: number; y: number; r: number };
  horizon: number;
  /** Where the sky starts, from the left, and how deep its water is. */
  left: number;
  deep: number;
  /** How large the pen is. */
  pen: number;
  dark: boolean;
  /** The greeting, which the lines keep clear of: x, y, width, height. */
  words: [number, number, number, number];
}
type Brings = (to: Landing) => Promise<void>;

let brings: Brings | null = null;

/**
 * The next horizon drawn has its sun brought to it: it is drawn just up, says
 * where that is, and goes on once `by` is done. Returns how to take that back.
 * Asked for less movement, it is drawn as ever and brings nobody.
 */
export function bringTheSun(by: Brings): () => void {
  brings = by;
  return () => {
    if (brings === by) brings = null;
  };
}

export interface Horizon {
  /** Draw again: the theme has changed. */
  again: () => void;
  end: () => void;
}

const NONE: Horizon = { again() {}, end() {} };

/**
 * @param box   the sky: it has `--hy`, how far down the horizon is
 * @param words the greeting, which the lines keep clear of
 */
export async function drawHorizon(
  box: HTMLElement,
  words: HTMLElement,
  { now, still }: { now: Date; still: boolean }
): Promise<Horizon> {
  const made = await drawing();
  if (!made || !box.isConnected) return NONE;
  const { canvas, gl, at } = made;
  const hour = lightAt(now);
  const bring = still ? null : brings;
  brings = null;
  let light: Light = bring ? JUST_UP : hour;
  const moving = (!risen || !!bring) && !still;
  box.insertBefore(canvas, box.firstChild);

  let frame = 0;
  let gone = false;
  let began = 0;
  let time = 20;
  let size = { width: 0, height: 0, horizon: 0, edge: 0, small: false };

  function lay() {
    const frameBox = canvas.getBoundingClientRect();
    const said = words.getBoundingClientRect();
    const style = getComputedStyle(box);
    const root = Number.parseFloat(
      getComputedStyle(document.documentElement).fontSize
    );
    const small = innerWidth < 1024;
    size = {
      width: canvas.clientWidth,
      height: canvas.clientHeight,
      horizon: Number.parseFloat(style.getPropertyValue('--hy')) * root,
      edge: said.right - frameBox.left,
      small,
    };
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at('u_css'), size.width, size.height);
    gl.uniform1f(at('u_dpr'), dpr);
    gl.uniform1f(at('u_hy'), size.horizon);
    gl.uniform1f(at('u_k'), size.width < 700 ? 0.72 : 1);
    gl.uniform1f(at('u_bar'), small ? 1 : 0);
    gl.uniform4f(
      at('u_say'),
      said.left - frameBox.left,
      said.top - frameBox.top,
      said.width,
      said.height
    );
    const colour = (name: string) => rgb(style.getPropertyValue(name).trim());
    gl.uniform3f(at('u_paper'), ...colour('--color-background'));
    gl.uniform3f(at('u_ink'), ...colour('--color-line'));
    gl.uniform3f(at('u_deep'), ...rgb('#4a1214'));
    gl.uniform1f(at('u_dark'), style.colorScheme === 'dark' ? 1 : 0);
    lit();
  }

  function lit() {
    gl.uniform4f(at('u_l'), light.gold, light.pink, light.dusk, light.night);
  }

  /** `risenBy`: 0 under the horizon, 1 where it is at this hour. */
  function draw(risenBy: number) {
    // The page that leaves keeps a copy of it, as it is now.
    drawsAgain(canvas, () => draw(risenBy));
    const { x, y, r } = sunIn(size, light);
    const under = bring ? y : Math.max(y, size.horizon + r * 1.25);
    gl.uniform3f(at('u_sun'), x, mix(under, y, risenBy), r);
    gl.uniform1f(at('u_time'), time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function step(stamp: number) {
    frame = 0;
    if (gone) return;
    began ||= stamp;
    const spent = stamp - began;
    const slow = 1 - easeBoth(clamp((spent - RISE_MS) / (REST_MS - RISE_MS)));
    time += 0.016 * slow;
    if (bring) {
      light = between(JUST_UP, hour, easeBoth(clamp(spent / ON_MS)));
      lit();
    }
    draw(easeOut(clamp(spent / RISE_MS)));
    // Scrolled past it, the rest is not worth the battery: it is there.
    if (spent < REST_MS && scrollY < 4) frame = requestAnimationFrame(step);
    else rest();
  }

  function rest() {
    light = hour;
    lit();
    draw(1);
    risen = true;
  }

  function redraw() {
    if (gone) return;
    lay();
    if (!frame) draw(moving && !risen ? 0 : 1);
  }

  /** Where its sun stands now, for whoever brings it. */
  function landing(): Landing {
    const { left, top } = canvas.getBoundingClientRect();
    const said = words.getBoundingClientRect();
    const { x, y, r } = sunIn(size, light);
    return {
      sun: { x: left + x, y: top + y, r },
      horizon: top + size.horizon,
      left,
      deep: size.height - size.horizon,
      pen: size.width < 700 ? 0.72 : 1,
      dark: getComputedStyle(box).colorScheme === 'dark',
      words: [said.left, said.top, said.width, said.height],
    };
  }
  const goOn = () => {
    if (!gone) frame = requestAnimationFrame(step);
  };

  lay();
  draw(moving ? 0 : 1);
  // It has risen once, or it is there already in the picture over this one.
  canvas.style.transition = risen || bring ? 'none' : '';
  canvas.classList.add('on');
  if (bring) void bring(landing()).then(goOn, goOn);
  else if (moving) goOn();
  else risen = true;

  let later: ReturnType<typeof setTimeout> | undefined;
  const watch = new ResizeObserver(() => {
    clearTimeout(later);
    later = setTimeout(() => {
      const same =
        Math.abs(canvas.clientWidth - size.width) < 1 &&
        Math.abs(canvas.clientHeight - size.height) < 1;
      if (!same) redraw();
    }, 60);
  });
  watch.observe(box);
  // The greeting is another width once its own letters are here.
  void document.fonts?.ready.then(redraw);

  return {
    again: redraw,
    end() {
      gone = true;
      cancelAnimationFrame(frame);
      clearTimeout(later);
      watch.disconnect();
      canvas.remove();
      canvas.classList.remove('on');
    },
  };
}
