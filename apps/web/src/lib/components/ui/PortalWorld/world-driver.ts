/**
 * One portal's world on one surface (Codex-4mxee.10.1, 10.3): its colours,
 * its lift and pace, its clock, and where its words are, handed to the
 * renderer (`world-gl.ts`) frame by frame. The Svelte components
 * (`CardWorld`, `PathWorld`, `WorldPreview`) are thin over this.
 *
 * THE ORDER (prototype H `kit/portalfade.js` cardWorlds, fadeWorlds):
 *  1. its palette, from the cover (or the brand's three colours), for the
 *     ground it stands on;
 *  2. a card's or Your portal's first frame at its own strength, read where
 *     it shows, for its lift (`world-lift.ts`): never shown;
 *  3. a card's motion over five seconds of its own time, for its pace;
 *  4. then it shows, lifted, still until it is made live.
 * Nothing shows before 4: the canvas stays hidden and the surface's own CSS
 * ground is what is seen, as with no WebGL2 at all.
 */
import {
  brandLights,
  coverLights,
  type Rgb,
  rgbCss,
  type WorldPalette,
  worldPalette,
} from './world-colours';
import {
  addWorldView,
  type Captured,
  prefersReducedMotion,
  type WorldFrame,
  type WorldView,
} from './world-gl';
import {
  blockMotion,
  DIM,
  LIFT_MOST,
  type Lift,
  liftFrom,
  MOTION_WINDOW_S,
  meanMotion,
  type PixelBox,
  paceFor,
  YOURS_MOST,
} from './world-lift';
import type { PortalWorldId, WorldArc } from './world-model';

/**
 * Where a world is drawn:
 *  - card: a portal card's ground, still unless made live, lifted and paced;
 *  - yours: Your portal's ground, live, lifted to its own floor, its words
 *    held firmly and its title kept as it was;
 *  - page: a portal's own page (lane B), at its own strength.
 */
export type WorldMode = 'card' | 'yours' | 'page';

/**
 * How much a card's world moves in five seconds of its own time when it is
 * just right, in `blockMotion`'s units: Salt's live card in prototype H (round
 * P6c §5: "salt looks good subtle"), MEASURED there with H's own block measure
 * (tools/motion-portal-6c.mjs) on Chrome's GPU at 1440: 8.79, on 2026-12-15.
 */
export const MOTION_MARK = 8.8;

/**
 * Night on a card: its clouds' drift a second of its own time, and its low
 * cloud (H P6c §5). H tuned 0.6 for one cover (Thirteen Moons); here every
 * Night card takes 1, the headroom a dull cover needs to reach Salt's motion
 * (Tending the Grief: 0.54 of Salt at 0.6 and the fastest pace, 0.8 at 1,
 * motion-e10.cjs). A card that then moves more is slowed by its own pace.
 */
const NIGHT_DRIFT = [0.06, 0] as const;
const NIGHT_LOW = 1;

/** A world's clock starts well into its drift, not at its first frame. */
const START_S = 12;
/** How many windows of MOTION_WINDOW_S a card's motion is read over. */
const MOTION_SAMPLES = 3;
/** A gap longer than this is a pause, not time passing: it goes on from the frame it showed. */
const PAUSE_MS = 250;

export interface WorldSurface {
  /** The element the canvas fills: its box is the world's. */
  canvas: HTMLCanvasElement;
  /** The box the world belongs to (the card, Your portal's panel). */
  host: Element;
  name: string;
  mode: WorldMode;
  world: PortalWorldId;
  cover: string | null;
  arc: WorldArc;
  /**
   * The second its clock starts at (12 by default). The studio's tiles start
   * at 20, the moment H's stills are made at (`studioworld.js` seek(20)).
   */
  from?: number;
  /** The ground it stands on, read where it sits; dark decides the palette. */
  ground: () => { colour: Rgb; dark: boolean } | null;
  /** The words it keeps its light from: at most four boxes are used. */
  words?: () => Element[];
  /** Your portal: the title and cover words its lifted dim is kept from. */
  titles?: () => Element[];
  /** Where it shows, in its own pixels: below the cover, or outside the head. */
  showsIn?: (shot: Captured) => PixelBox;
  /**
   * A portal's page: where its world is in the story now, read each frame,
   * as it travels from chapter to chapter (`$lib/portals/sales/travel`).
   */
  arcNow?: (now: number) => WorldArc;
  /** Its first shown frame's mean colour, for the cover's scrim (`--pf-world`). */
  onDrawn?: (tone: string) => void;
  /** Its card's pace and lift, written on it for the probes. */
  onMeasured?: (measure: { dim: number; hold: number; pace: number }) => void;
  /** Its palette and the cover's lights, as read: for a CSS ground of the same colours. */
  onPalette?: (palette: WorldPalette, lights: readonly Rgb[]) => void;
}

export interface WorldHandle {
  live(on: boolean): void;
  /** Its colours or ground changed (a theme, a card style): read and draw again. */
  refresh(): void;
  /** Another world or cover (the studio's picker). */
  set(next: {
    world?: PortalWorldId;
    cover?: string | null;
    arc?: WorldArc;
  }): void;
  stop(): void;
}

/** A world's own clock: it runs only while its world is drawn frame after frame. */
export function worldClock(
  pace = 1,
  from = START_S
): { (now: number): number; pace: number } {
  let t = from;
  let last = 0;
  const clock = (now: number) => {
    if (last && now - last < PAUSE_MS) t += ((now - last) / 1000) * clock.pace;
    last = now;
    return t;
  };
  clock.pace = pace;
  return clock;
}

/** Boxes of `elements` in the canvas's height units, y up, as the shader reads them. */
export function boxesIn(
  canvas: DOMRect,
  rects: readonly DOMRect[],
  slots: number
): Float32Array {
  const out = new Float32Array(slots * 4);
  if (!canvas.height) return out;
  let i = 0;
  for (const b of rects) {
    if (i >= slots) break;
    if (!b.height || b.bottom <= canvas.top || b.top >= canvas.bottom) continue;
    out[i * 4] = ((b.left + b.right) / 2 - canvas.left) / canvas.height;
    out[i * 4 + 1] = (canvas.bottom - (b.top + b.bottom) / 2) / canvas.height;
    out[i * 4 + 2] = (b.right - b.left) / 2 / canvas.height;
    out[i * 4 + 3] = (b.bottom - b.top) / 2 / canvas.height;
    i += 1;
  }
  return out;
}

/** The mean colour of every seventh pixel: what the world looks like, as a whole. */
export function toneOf(shot: Captured): string {
  const d = shot.pixels;
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let i = 0; i + 2 < d.length; i += 28) {
    r += d[i];
    g += d[i + 1];
    b += d[i + 2];
    n += 1;
  }
  return n
    ? rgbCss([r / n / 255, g / n / 255, b / n / 255])
    : rgbCss([0, 0, 0]);
}

async function lightsFor(cover: string | null, host: Element): Promise<Rgb[]> {
  if (!cover) return brandLights(host);
  try {
    return await coverLights(cover);
  } catch {
    return brandLights(host);
  }
}

/**
 * The world at its starting moment, drawn once off screen at each size and
 * read back: the Front's poster, baked in the studio (Codex-4mxee.12.3; D2
 * figure 6; H `tools/front-1-poster.mjs`, which reads the world view's own
 * canvas). Drawn as a page world draws its first frame (`START_S`, no lift),
 * its lights read from `host` and its words' boxes from where they sit now,
 * so the moving world that starts at that moment fades in over the same
 * picture. Null when it cannot draw: no ground, or no WebGL2.
 */
export async function captureWorld(
  surface: Pick<
    WorldSurface,
    'canvas' | 'host' | 'name' | 'world' | 'arc' | 'ground' | 'words'
  >,
  sizes: readonly { width: number; height: number }[]
): Promise<Captured[] | null> {
  const ground = surface.ground();
  if (!ground) return null;
  // A view that never shows a frame of its own: it is here to capture.
  const view = addWorldView(surface.canvas, {
    name: surface.name,
    host: surface.host,
    frame: () => null,
  });
  if (!view) return null;
  try {
    const palette = worldPalette({
      lights: await lightsFor(null, surface.host),
      world: surface.world,
      dark: ground.dark,
      ground: ground.colour,
    });
    const frame: WorldFrame = {
      world: surface.world,
      palette,
      arc: surface.arc,
      time: START_S,
      dim: 0,
      hold: 0,
      quiet: boxesIn(
        surface.canvas.getBoundingClientRect(),
        (surface.words?.() ?? []).map((el) => el.getBoundingClientRect()),
        4
      ),
      qdim: 0,
      low: 0,
    };
    const shots: Captured[] = [];
    for (const size of sizes) shots.push(await view.capture(frame, size));
    return shots;
  } finally {
    view.stop();
  }
}

/** Start a world on a surface; null when it cannot draw (no WebGL2): the CSS ground stays. */
export function startWorld(surface: WorldSurface): WorldHandle | null {
  let { world, cover, arc } = surface;
  let palette: WorldPalette | null = null;
  let lift: Lift | null = surface.mode === 'page' ? { dim: 0, hold: 0 } : null;
  let stopped = false;
  let drawn = false;
  let epoch = 0;
  const clock = worldClock(1, surface.from);
  const quiet = new Float32Array(16);
  const card = surface.mode === 'card';
  const yours = surface.mode === 'yours';

  const frameAt = (time: number, strength = false): WorldFrame | null => {
    if (!palette || (!lift && !strength)) return null;
    const rect = surface.canvas.getBoundingClientRect();
    const words = surface.words?.() ?? [];
    quiet.set(
      boxesIn(
        rect,
        words.map((el) => el.getBoundingClientRect()),
        4
      )
    );
    const night = card && world === 'night';
    return {
      world,
      palette,
      arc: surface.arcNow?.(performance.now()) ?? arc,
      time,
      dim: strength || !lift ? 0 : lift.dim,
      hold: strength || !lift ? 0 : lift.hold,
      quiet,
      // Your portal, lifted, keeps its old dim round its title (H P6c §6);
      // not at its own strength, which is read everywhere.
      qdim: yours && !strength ? DIM : 0,
      qt: yours
        ? boxesIn(
            rect,
            (surface.titles?.() ?? []).map((el) => el.getBoundingClientRect()),
            2
          )
        : undefined,
      drift: night
        ? [NIGHT_DRIFT[0] * (time - START_S), NIGHT_DRIFT[1] * (time - START_S)]
        : undefined,
      low: night ? NIGHT_LOW : 0,
    };
  };

  const view: WorldView | null = addWorldView(surface.canvas, {
    name: surface.name,
    host: surface.host,
    frame: (now) => frameAt(clock(now)),
    onShown: (shot) => {
      if (drawn) return;
      drawn = true;
      surface.onDrawn?.(toneOf(shot));
    },
  });
  if (!view) return null;

  /**
   * A card's motion below its cover over MOTION_SAMPLES windows of
   * MOTION_WINDOW_S seconds at `pace`, one after another from its start: the
   * mean of each window's block motion; null when it could not be read.
   */
  const motionAt = async (pace: number): Promise<number | null> => {
    const frames: WorldFrame[] = [];
    for (let i = 0; i <= MOTION_SAMPLES; i += 1) {
      const frame = frameAt(START_S + i * MOTION_WINDOW_S * pace);
      if (!frame) return null;
      frames.push(frame);
    }
    const shots = await Promise.all(frames.map((frame) => view.capture(frame)));
    const [first] = shots;
    if (!first) return null;
    const top = surface.showsIn?.(first)?.[1] ?? 0;
    const windows: (number | null)[] = [];
    for (let i = 1; i < shots.length; i += 1) {
      const a = shots[i - 1];
      const b = shots[i];
      if (a && b)
        windows.push(blockMotion(a.pixels, b.pixels, b.width, b.height, top));
    }
    return meanMotion(windows);
  };

  /** Read its colours, then its lift and pace, then show it. A newer read wins. */
  const prepare = async () => {
    epoch += 1;
    const mine = epoch;
    const ground = surface.ground();
    if (!ground) return;
    const lights = await lightsFor(cover, surface.host);
    if (stopped || mine !== epoch) return;
    palette = worldPalette({
      lights,
      world,
      dark: ground.dark,
      ground: ground.colour,
    });
    surface.onPalette?.(palette, lights);
    if (surface.mode !== 'page') {
      const strength = frameAt(START_S, true);
      if (!strength) return;
      const own = await view.capture(strength);
      if (stopped || mine !== epoch) return;
      const box =
        surface.showsIn?.(own) ?? ([0, 0, own.width, own.height] as const);
      const measured = liftFrom(
        own.pixels,
        own.width,
        own.height,
        box,
        palette[3],
        yours ? YOURS_MOST : LIFT_MOST
      );
      lift = yours ? { dim: measured.dim, hold: 1 } : measured;
    }
    // (Under reduced motion it never moves, so its pace is not read: its
    // first frame shows without waiting on eight more.)
    if (card && lift && !prefersReducedMotion()) {
      // Read at its own pace over a few windows, then again at the pace that
      // gave: the second read corrects the first (motion is not quite in
      // proportion to pace), so each card lands near Salt's (H P6c §5).
      const first = await motionAt(1);
      if (stopped || mine !== epoch) return;
      const guess = paceFor(first, MOTION_MARK);
      const again = await motionAt(guess);
      if (stopped || mine !== epoch) return;
      clock.pace = paceFor(again, MOTION_MARK, guess);
      surface.onMeasured?.({
        dim: lift.dim,
        hold: lift.hold,
        pace: clock.pace,
      });
    } else if (lift) {
      surface.onMeasured?.({
        dim: lift.dim,
        hold: lift.hold,
        pace: clock.pace,
      });
    }
    view.start();
    view.redraw();
  };

  const run = () => {
    prepare().catch(() => {
      // A context lost mid-read: the next refresh, or its return, reads again.
    });
  };
  run();

  return {
    live: (on) => view.live(on),
    refresh: run,
    set(next) {
      const changed =
        (next.world !== undefined && next.world !== world) ||
        (next.cover !== undefined && next.cover !== cover);
      world = next.world ?? world;
      cover = next.cover !== undefined ? next.cover : cover;
      arc = next.arc ?? arc;
      if (changed) run();
      else view.redraw();
    },
    stop() {
      stopped = true;
      view.stop();
    },
  };
}
