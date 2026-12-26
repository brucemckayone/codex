/**
 * The moving picture behind the front page, from its first frame to when it
 * is let go of. One canvas as wide as the page and a little higher than the
 * screen goes down the page with it, and one shader draws whatever part of
 * the land is there: the words stand over it, and it is laid out from them.
 *
 * WHAT IT COSTS IS KEPT DOWN. A part is worked out, in a worker, only as it
 * comes near, and at half the pace when nothing moves. All that starts it,
 * holds it back and lets go of it is `./scene`, the same for every page.
 *
 * WHERE IT CANNOT BE DRAWN the page keeps its still pictures
 * (`data-still`, `styles/front.css`).
 */
import MARK_URL from '../art/mark-288.webp?url';
import { beginButton } from './begin';
import { BOX } from './body';
import { breath } from './breath';
import { clamp } from './ease';
import { landCrew } from './jobs';
import { type Layout, layOut, scenesNear } from './layout';
import { markMask } from './letters';
import { type Measurer, measurer } from './measure';
import { type Drawing, type Scene, type Stage, startScene } from './scene';
import {
  createScenes,
  MAPS,
  type MapName,
  navelOf,
  type Scenes,
} from './scenes';
import {
  breathAt,
  chestAt,
  type Going,
  goOn,
  NOWHERE,
  OPENING,
  openingAt,
} from './scroll';
import { WINS } from './shader-size';

/** Nothing has moved for this long, in milliseconds: every second frame will do. */
const RESTING = 2500;
/** How much of the screen the canvas goes over it at the top (it is 124lvh high). */
const OVER = 0.12;

/** The opening runs once a visit. */
const SEEN = 'fp-opened';
const opened = {
  is(): boolean {
    try {
      return sessionStorage.getItem(SEEN + location.pathname) === '1';
    } catch {
      return false;
    }
  },
  mark(): void {
    try {
      sessionStorage.setItem(SEEN + location.pathname, '1');
    } catch {
      // It runs again next time.
    }
  },
};

/** Paper that is stirred by the pointer: five places, each with how hard. */
function stirred(still: boolean) {
  const places = Array.from({ length: 5 }, () => [0, -1e5, 0, 0]);
  let i = 0;
  let last: [number, number] | null = null;
  return {
    lift: () => {
      last = null;
    },
    by(x: number, y: number) {
      if (last && !still) {
        const dx = clamp(x - last[0], -60, 60);
        const dy = clamp(y - last[1], -60, 60);
        if (Math.hypot(x - places[i][0], y - places[i][1]) > 46) {
          i = (i + 1) % places.length;
          places[i] = [x, y, 0, 0];
        }
        const [, , a, b] = places[i];
        places[i] = [
          x,
          y,
          clamp(a + dx * 0.5, -70, 70),
          clamp(b + dy * 0.5, -70, 70),
        ];
      }
      last = [x, y];
    },
    settle(dt: number): number[] {
      for (const place of places) {
        place[2] *= 1 - dt * 2.6;
        place[3] *= 1 - dt * 2.6;
      }
      return places.flat();
    },
  };
}

/** The front page, drawn. Null where the page has no place for it. */
export function startLand(root: HTMLElement): Scene | undefined {
  const canvas = root.querySelector<HTMLCanvasElement>('.fp-world');
  if (!canvas) return undefined;
  const { dataset } = root;
  let settle: ReturnType<typeof setTimeout> | undefined;
  return startScene({
    canvas,
    on: root,
    shader: async () => (await import('./shader')).FRAG,
    maps: MAPS,
    begin: (stage) => begin(root, stage),
    ondrawn() {
      dataset.drawn = '';
      // The plain dark ground goes once the drawing has come up over it.
      settle = setTimeout(() => {
        dataset.settled = '';
      }, 900);
    },
    onstill() {
      clearTimeout(settle);
      dataset.still = '';
      for (const mark of ['drawn', 'settled', 'pressed', 'grown'])
        delete dataset[mark];
      root.querySelector('.fp-shot')?.removeAttribute('data-printed');
    },
  });
}

/**
 * The shader can print a row of pictures as well. This page has none in its
 * drawing and it is never read, but one has to be there.
 */
function emptyRow({ gl, unit }: Stage<MapName>['picture'], gone: AbortSignal) {
  const row = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit('u_pics'));
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, row);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 1, 1, 1);
  gone.addEventListener('abort', () => gl.deleteTexture(row), { once: true });
}

async function begin(root: HTMLElement, stage: Stage<MapName>) {
  const { picture, gone, wake } = stage;
  const look = measurer(root);
  const work = landCrew(gone);
  emptyRow(picture, gone);
  const mask = await markMask(MARK_URL);
  const mark = mask && (await work('mark', mask));
  if (gone.aborted || !mark) return null;
  picture.map('u_field', 'fine4', mark.n, mark.n, mark.out);
  // Nothing is quiet until it is known where the words are.
  picture.set('u_page', [1, 1]);
  await breath();
  /** How large the page is, and how large it was when it was last read. */
  const large = () => {
    const { width, height } = root.getBoundingClientRect();
    return `${width} ${height}`;
  };
  let read = large();
  const inItsLetters = document.fonts?.status !== 'loading';
  const page = look.page();
  if (gone.aborted || !page) return null;

  /** The page as it is laid out now, and where its own top is in the document. */
  const place = { layout: layOut(page), top: look.top() };
  const scenes = createScenes({
    root,
    look,
    picture,
    work,
    mark,
    layout: () => place.layout,
    wake,
    gone,
  });
  // The first frame already keeps away from the words.
  await scenes.quiet();

  let again: ReturnType<typeof setTimeout> | undefined;
  const laid = () => {
    read = large();
    const now = look.page();
    if (now) {
      place.layout = layOut(now);
      place.top = look.top();
      wake();
    }
    clearTimeout(again);
    again = setTimeout(() => scenes.again(), 400);
  };
  // It speaks up once as it begins, and nothing has changed then.
  const size = new ResizeObserver(() => {
    if (large() !== read) laid();
  });
  size.observe(root);
  // Other letters may be as high, and stand elsewhere: read in those, it is
  // read again in its own.
  if (!inItsLetters)
    void document.fonts.ready.then(() => {
      if (!gone.aborted) laid();
    });
  window.addEventListener('resize', laid, { signal: gone, passive: true });
  gone.addEventListener(
    'abort',
    () => {
      clearTimeout(again);
      size.disconnect();
    },
    { once: true }
  );
  return drawing(root, stage, look, scenes, mark.eye, place);
}

function drawing(
  root: HTMLElement,
  { picture, still, gone, wake }: Stage<MapName>,
  look: Measurer,
  scenes: Scenes,
  eye: [number, number],
  place: { layout: Layout; top: number }
): Drawing {
  const on = { signal: gone, passive: true };
  const { ready } = scenes;
  const { set } = picture;
  const canvas = root.querySelector<HTMLElement>('.fp-world');
  let going: Going = NOWHERE;
  let moved = 0;
  const stirs = () => {
    moved = performance.now();
    wake();
  };

  // ── The opening ──
  let began: number | null = null;
  let skipped = 0;
  let over = still || opened.is();
  const settled = (now: number) =>
    over || (began !== null && now - began + skipped > OPENING + 1);
  // The space's own name, pressed on its own page: once more from the start.
  document.querySelector('.vb .dr-me')?.addEventListener(
    'click',
    () => {
      if (still) return;
      over = false;
      began = null;
      skipped = 0;
      stirs();
    },
    on
  );

  // ── The pointer ──
  const paper = stirred(still);
  let pointer: [number, number] = [0, 0];
  let mouse: { x: number; y: number; when: number } | null = null;
  let lamp: [number, number] | null = null;
  window.addEventListener(
    'pointermove',
    (event) => {
      const { clientX: x, clientY: y } = event;
      if (event.pointerType === 'mouse')
        mouse = { x, y, when: performance.now() };
      pointer = [(x / innerWidth) * 2 - 1, (y / innerHeight) * 2 - 1];
      paper.by(x, y + window.scrollY - place.top);
      if (!still) stirs();
    },
    on
  );
  window.addEventListener(
    'scroll',
    () => {
      paper.lift();
      stirs();
    },
    on
  );

  // ── The picture to try, printed into the paper ──
  const shot = look.one('.fp-shot');
  const photograph = shot?.querySelector('img');
  let shape = 0;
  let shown = 0;
  let wanted = 0;
  const print = () => {
    if (!photograph?.naturalWidth || shape || picture.lost) return;
    try {
      picture.photograph('u_film', photograph);
    } catch {
      // Not lent to a drawing by whoever keeps it: it stays as it is.
      return;
    }
    shape = photograph.naturalWidth / photograph.naturalHeight;
    wake();
  };
  if (photograph?.complete) print();
  photograph?.addEventListener('load', print, on);

  const part = look.one('.fp-begin');
  const begin =
    part &&
    beginButton(part, {
      gone,
      still,
      corner: () => {
        const { left, top } = root.getBoundingClientRect();
        return { x: left, y: top };
      },
      wake: stirs,
      drawn: () => !picture.lost,
    });

  return {
    resting: (now) => performance.now() - moved > RESTING && settled(now),
    frame({ now, dt, wide, high, scroll }) {
      const l = place.layout;
      const { vh, vw, k } = l;
      const sy = scroll - place.top;
      began ??= now;
      scenes.need(scenesNear(l, sy));

      // Scrolling hurries the opening on.
      if (!over && now - began + skipped < OPENING && sy > 40)
        skipped += dt * 5;
      const t = over ? 99 : now - began + skipped;
      if (t > OPENING && !over) opened.mark();
      const alive = !still && (over || t > OPENING);

      const from = Math.round(sy - vh * OVER);
      if (canvas) canvas.style.transform = `translate3d(0,${from}px,0)`;
      set('u_css', [wide, high]);
      set('u_dpr', picture.dpr);
      set('u_top', from);
      set('u_time', still ? 12 : now % 3600);
      set('u_vh', vh);
      set('u_scroll', sy);
      set('u_k', k);
      set('u_eye', eye);
      set('u_ptr', pointer);
      set('u_tr[0]', paper.settle(dt), true);

      const S = l.mark.w / 0.76;
      const lies = (at: { x: number; y: number }, s: number) => [
        at.x + (eye[0] - 0.5) * s,
        at.y - (eye[1] - 0.5) * s,
      ];
      set('u_mk', [...lies(l.mark, S), S, (l.fig.H * 0.078) / 0.76]);
      const opening = openingAt(t, over);
      set('u_front', opening.front);
      set('u_ring', opening.ring);
      const breath = breathAt(now, alive);
      set('u_pulse', breath.pulse);
      set('u_wave', breath.wave);
      set('u_run', breath.run);

      // The lamp: carried by the pointer, a moment behind it. With no pointer
      // it wanders a little along the top of the name.
      const { name } = l;
      const by =
        !still && mouse && performance.now() - mouse.when < 9000 ? mouse : null;
      const to: [number, number] = by
        ? [by.x, by.y + sy]
        : still
          ? [vw * 0.3, name.y - name.h * 0.35]
          : [
              vw * (0.5 + 0.4 * Math.sin(now * 0.21 + 3.6)),
              name.y + name.h * (-0.3 + 0.22 * Math.sin(now * 0.13 + 1)),
            ];
      lamp ??= to;
      const q = Math.min(1, dt * (by ? 2.4 : 0.8));
      lamp = [lamp[0] + (to[0] - lamp[0]) * q, lamp[1] + (to[1] - lamp[1]) * q];
      set('u_lamp', lamp);
      set('u_nm', ready.name);

      going = goOn(going, { sy, dt, t, quick: over, still }, l);
      set('u_heat', l.heat);
      set('u_dawn', l.dawn);
      set('u_wat', l.water);
      set('u_ln', l.land);
      set('u_see', going.see ?? 0);
      set('u_draw', going.draw * 1.62);
      set('u_lit', going.lit);
      set('u_eve', going.eve);
      const { sun } = l;
      set('u_sun', [
        ...lies({ x: sun.x, y: sun.y + going.sink }, l.sunS),
        sun.R,
        l.sunS,
      ]);
      set('u_sk', [going.sink, still ? 0 : 1, l.dawn[1], sun.y - sun.R * 1.15]);
      set('u_fall', [l.lip, l.pool, l.gapW, 0]);
      set('u_lb', ready.land);
      set('u_th', ready.river);
      set('u_nb', [ready.roots[0], ready.roots[1], l.inn, l.inn]);

      set('u_fed', going.fed);
      set('u_down', going.down);
      set('u_fb', BOX);
      set('u_eb', ready.end);
      if (ready.word) set('u_wb', ready.word);
      const pressed = begin?.(l.begin, dt);
      if (pressed) {
        set('u_btn', pressed.button);
        set('u_hit', pressed.ring);
      }
      const chest = chestAt(now, still);
      set('u_inh', chest.breath);
      set('u_beat', chest.beat);
      set('u_per', [...navelOf(l), l.fig.H, l.fig.y]);

      // A photograph is in its own colours, and opens as it comes up.
      const windows = new Float32Array(WINS * 4);
      const how = new Float32Array(WINS * 4);
      if (shot && shape && l.shot) {
        const { x, y, w, h } = l.shot;
        const near = y < sy + vh * 1.12 && y + h > sy - vh * OVER;
        if (near && y + h * 0.18 < sy + vh) wanted = 1;
        shown = still ? 1 : shown + (wanted - shown) * Math.min(1, dt * 2.6);
        if (near) {
          windows.set([x, y, w, h]);
          how.set([1, 99, shown, 1]);
          if (wanted || still) shot.dataset.printed = '';
        }
      }
      set('u_filmA', shape);
      set('u_win[0]', windows, true);
      set('u_wi[0]', how, true);

      return true;
    },
  };
}
