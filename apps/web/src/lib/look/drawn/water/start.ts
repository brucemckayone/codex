/**
 * The water behind a visitor's Explore, from its first frame to when it is let
 * go of. One canvas as wide as the page and a little higher than the screen
 * goes down the page with it, and one shader draws whatever part of the ground
 * is there. All that starts it, holds it back and lets go of it is
 * `../land/scene`, the same for every page.
 *
 * WHERE IT CANNOT BE DRAWN the page says so (`onstill`): the streams stand
 * still at its top, and the night is a plain one (`styles/explore-visit.css`).
 */
import MARK_URL from '../art/mark-288.webp?url';
import { breath } from '../land/breath';
import { markMask } from '../land/letters';
import {
  type Drawing,
  type Scene,
  type Stage,
  startScene,
} from '../land/scene';
import { waterCrew } from './jobs';
import { type Laid, layOut, shares } from './lay';
import { measurer } from './measure';
import { edges, type Flow } from './streams';

const MAPS = ['u_riv', 'u_quiet', 'u_field', 'u_bank'] as const;
type MapName = (typeof MAPS)[number];

/** How much of the screen the canvas goes over it at the top (it is 124lvh high). */
const OVER = 0.12;
/** How many lines the whole of the water has. */
const LINES = 26;
/** Nothing has moved for this long, in milliseconds: every second frame will do. */
const RESTING = 2500;
/** The page has stood for this long before it is measured again. */
const SETTLES = 80;

export interface Water extends Scene {
  /** What stands on the page is another, or stands elsewhere. */
  again(): void;
}

interface WaterAsk {
  /** Which topic is chosen, from the left; -1 when none is. */
  turned: () => number;
  onstill: () => void;
}

/** Where everything is now: all of it from one reading of the page. */
interface Now {
  laid: Laid;
  water: Flow;
  /** Its edges, and how it was shared out when they were worked out (`said`). */
  out: Float32Array<ArrayBuffer>;
  made: string;
  topics: number;
  narrow: boolean;
  W: number;
  H: number;
}

const said = (share: readonly number[]): string =>
  share.map((s) => s.toFixed(4)).join();

/** Null where the page has no place for it. */
export function startWater(root: HTMLElement, ask: WaterAsk): Water | null {
  const canvas = root.querySelector<HTMLCanvasElement>('.xv-world');
  if (!canvas) return null;
  let again = () => {};
  const scene = startScene<MapName>({
    canvas,
    on: root,
    shader: async () => (await import('./shader')).FRAG,
    maps: MAPS,
    begin: async (stage) => {
      const begun = await begin(root, canvas, stage, ask.turned);
      if (begun) again = begun.again;
      return begun;
    },
    ondrawn: () => {
      root.dataset.drawn = '';
    },
    onstill: () => {
      delete root.dataset.drawn;
      ask.onstill();
    },
  });
  return { ...scene, again: () => again() };
}

async function begin(
  root: HTMLElement,
  canvas: HTMLElement,
  stage: Stage<MapName>,
  turned: () => number
): Promise<(Drawing & { again: () => void }) | null> {
  const { picture, still, gone, wake } = stage;
  const look = measurer(root);
  const work = waterCrew(gone);
  // Its words are measured, so they are in their own letters first.
  await document.fonts?.ready;
  const mask = await markMask(MARK_URL);
  const mark = mask && (await work('field', mask));
  if (gone.aborted || !mark) return null;
  picture.map('u_field', 'fine4', mark.n, mark.n, mark.out);
  const source = { eye: mark.eye, ...mark.tail };
  await breath();
  if (gone.aborted) return null;

  let now: Now | null = null;
  let top = look.top();
  let share: number[] = [];
  let poured = '';
  let turn = 0;
  // The choices open beside the list: it is narrower, and may be no longer.
  const list = root.querySelector('.xp-l');
  /** How large the page is, and how large it was when it was last read. */
  const large = () =>
    [root, list]
      .map((part) => part?.getBoundingClientRect())
      .map((box) => `${box?.width} ${box?.height}`)
      .join();
  let read = '';

  /**
   * Read the page, work out the ground for it, and change to it all at once.
   * The page is read in two goes with a breath between them, and all the rest
   * is away from it: on a slow phone this was one stop of an eighth of a second.
   */
  async function lay() {
    const mine = ++turn;
    // The foot is after the page, and the drawing goes on beneath it.
    root.style.setProperty('--xv-foot', `${look.foot()}px`);
    read = large();
    const page = look.page();
    if (!page) return;
    const laid = layOut(page, source);
    const { vw: W, H, phone, narrow } = page;
    const topics = page.topics.length;
    const even = shares(topics, narrow, -1);
    const running = work('run', {
      plan: laid.plan,
      share: even,
      count: LINES,
      W,
      H,
      cell: phone ? 6 : 9,
    });
    await breath();
    if (mine !== turn || gone.aborted) return;
    const { words, cards } = look.quiet();
    const [run, hush] = await Promise.all([
      running,
      work('quiet', {
        words,
        cards,
        W,
        H,
        pad: phone ? 2 : 4,
        wide: phone ? 2 : 3,
      }),
    ]);
    // The page has moved on, or they have.
    if (mine !== turn || gone.aborted || picture.lost || !run || !hush) return;
    const { flow: water, out, bank } = run;
    picture.map('u_bank', 'fine2', bank.w, bank.h, bank.out);
    picture.map('u_quiet', 'bytes2', hush.w, hush.h, hush.out);
    now = { laid, water, out, made: said(even), topics, narrow, W, H };
    top = look.top();
    poured = '';
    if (share.length !== water.N) share = shares(topics, narrow, turned());
    wake();
  }

  await lay();
  if (!now) return null;

  let soon: ReturnType<typeof setTimeout> | undefined;
  const again = () => {
    clearTimeout(soon);
    soon = setTimeout(() => void lay(), SETTLES);
  };
  // It speaks up once as it begins: nothing has changed then, and the page was
  // read, and all of it worked out, a second time.
  const size = new ResizeObserver(() => {
    if (large() !== read) again();
  });
  size.observe(root);
  if (list) size.observe(list);
  const theme = new MutationObserver(again);
  theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  window.addEventListener('resize', again, { signal: gone, passive: true });
  gone.addEventListener(
    'abort',
    () => {
      clearTimeout(soon);
      size.disconnect();
      theme.disconnect();
    },
    { once: true }
  );

  // ── What moves ──
  let moved = 0;
  /** Where they pressed, and how much of its ring is left. */
  let touch: [number, number, number] = [0, 0, 0];
  let began: number | null = null;
  let come = 0;
  const stirs = () => {
    moved = performance.now();
    wake();
  };
  const on = { signal: gone, passive: true };
  if (!still) {
    window.addEventListener('scroll', stirs, on);
    window.addEventListener('pointermove', stirs, on);
    root.addEventListener(
      'click',
      ({ clientX: x, clientY: y }) => {
        // A key presses from nowhere.
        if (!x && !y) return;
        touch = [x, y + window.scrollY - top, 1];
        stirs();
      },
      on
    );
  }

  /** Turns the water to what is chosen, and hands it to the shader when it has moved. */
  function pour(ground: Now, dt: number): boolean {
    const { water, out, topics, narrow } = ground;
    const want = shares(topics, narrow, turned());
    const turning = want.some((w, j) => Math.abs(w - share[j]) > 0.002);
    share = still
      ? want
      : share.map((s, j) => s + (want[j] - s) * Math.min(1, dt * 2.6));
    const key = said(share);
    if (key !== poured) {
      poured = key;
      if (key !== ground.made) edges(water, share, LINES, out);
      ground.made = key;
      picture.map('u_riv', 'exact4', water.cols, water.rows, out);
    }
    return turning;
  }

  const { set } = picture;
  let turning = false;
  return {
    again,
    resting: (at) =>
      !turning &&
      performance.now() - moved > RESTING &&
      began !== null &&
      at - began > 4,
    frame({ now: at, dt, wide, high, scroll }) {
      if (!now) return false;
      const { laid, water, W, H } = now;
      const { vh, k } = laid;
      began ??= at;
      turning = pour(now, dt);
      touch[2] = Math.max(0, touch[2] - dt / 1.6);

      const down = scroll - top;
      const from = Math.round(down - vh * OVER);
      canvas.style.transform = `translate3d(0,${from}px,0)`;
      // It comes down the page once, and is never waited for further on.
      const seen = down + vh * 1.2;
      come = still
        ? 1e6
        : Math.max(
            come,
            Math.min(seen, water.y0 + ((at - began) * vh) / 1.5),
            down > vh * 0.3 ? seen : 0
          );
      const breath = (at / 9) % 1;

      set('u_css', [wide, high]);
      set('u_page', [W, H]);
      set('u_dpr', picture.dpr);
      set('u_top', from);
      set('u_time', still ? 12 : at % 3600);
      set('u_vh', vh);
      set('u_k', k);
      set('u_rn', [water.y0, water.n]);
      set('u_rib', [water.N, water.per]);
      set('u_six', laid.side);
      set('u_eye', source.eye);
      set('u_pulse', still ? -9 : -0.2 + 1.6 * Math.min(1, breath / 0.5));
      set('u_come', come);
      set('u_dusk', laid.night);
      set('u_lake', laid.lake);
      set('u_mark', laid.mark);
      set('u_touch', touch);
      return true;
    },
  };
}
