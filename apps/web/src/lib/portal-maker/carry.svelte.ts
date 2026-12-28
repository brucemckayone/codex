/**
 * Carrying a stage or a practice to another place by hand.
 *
 * It starts once the finger has gone a little way, so a press on the same grip
 * is still a press. Near the top or the foot of the window the page comes
 * along. Escape, or a call that takes the finger away, puts everything back.
 *
 * A STAGE IS CARRIED FOLDED, and all the others are folded with it: open ones
 * are taller than a screen, and there would be no way to see where it goes.
 *
 * Where it would land is worked out from boxes alone (`landing`), so that can
 * be tried without a browser.
 */
import { tick } from 'svelte';

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Carried {
  stage: string;
  /** The practice; without one it is the stage itself. */
  content: string | null;
}

/** A stage as it lies on the screen. */
export interface Lay {
  stage: string;
  box: Box;
  /** Its practices: beside each other while it is folded, else under. */
  along: 'x' | 'y';
  parts: Box[];
  /** Where the first one would go. */
  empty: Box;
}

export interface Landing {
  /** The stage it would go into; null while a stage is carried. */
  stage: string | null;
  gap: number;
  /** The mark that is drawn there. */
  mark: Box;
  fills: boolean;
}

const THICK = 3;

/** The first one whose middle is still ahead, or after the last. */
const gapAt = (
  at: number,
  from: readonly number[],
  size: readonly number[]
) => {
  const gap = from.findIndex((start, i) => at < start + (size[i] ?? 0) / 2);
  return gap < 0 ? from.length : gap;
};

/** A line before one of these, or after the last. */
function lineAt(boxes: readonly Box[], gap: number, along: 'x' | 'y'): Box {
  const next = boxes[gap];
  const box = (next ?? boxes[boxes.length - 1]) as Box;
  if (along === 'y')
    return {
      left: box.left,
      top: (next ? box.top : box.top + box.height) - THICK / 2,
      width: box.width,
      height: THICK,
    };
  return {
    left: (next ? box.left : box.left + box.width) - THICK / 2,
    top: box.top,
    width: THICK,
    height: box.height,
  };
}

export function landing(
  carried: Carried,
  at: { x: number; y: number },
  lays: readonly Lay[]
): Landing | null {
  if (!lays.length) return null;
  if (!carried.content) {
    const boxes = lays.map(({ box }) => box);
    const gap = gapAt(
      at.y,
      boxes.map((b) => b.top),
      boxes.map((b) => b.height)
    );
    return { stage: null, gap, mark: lineAt(boxes, gap, 'y'), fills: false };
  }
  const over = (lays.find(({ box }) => at.y < box.top + box.height) ??
    lays[lays.length - 1]) as Lay;
  const { stage, along, parts, empty } = over;
  if (!parts.length) return { stage, gap: 0, mark: empty, fills: true };
  const gap =
    along === 'x'
      ? gapAt(
          at.x,
          parts.map((b) => b.left),
          parts.map((b) => b.width)
        )
      : gapAt(
          at.y,
          parts.map((b) => b.top),
          parts.map((b) => b.height)
        );
  return { stage, gap, mark: lineAt(parts, gap, along), fills: false };
}

/** How far the page goes each frame, with the finger this near an edge. */
export function pull(y: number, top: number, foot: number): number {
  const EDGE = 80;
  if (y < top + EDGE) return -Math.min(20, (top + EDGE - y) / 6);
  if (y > foot - EDGE) return Math.min(20, (y - foot + EDGE) / 6);
  return 0;
}

export interface CarryOptions {
  root(): HTMLElement | undefined;
  /** Read out of the page: each stage as it lies now. */
  lays(): Lay[];
  /** What the bar at the top of the window covers. */
  top(): number;
  drop(what: Carried, to: Landing): void;
}

export interface Carry {
  readonly what: Carried | null;
  readonly to: Landing | null;
  readonly at: { x: number; y: number };
  /** The press that ends a carry is not a press on what is under it. */
  readonly justNow: boolean;
  start(event: PointerEvent, what: Carried): void;
  stop(): void;
}

const FAR = 5;

export function createCarry({ root, lays, top, drop }: CarryOptions): Carry {
  let what = $state.raw<Carried | null>(null);
  let to = $state.raw<Landing | null>(null);
  let at = $state.raw({ x: 0, y: 0 });
  let justNow = false;
  let putDown: (() => void) | null = null;

  function start(event: PointerEvent, asked: Carried): void {
    if (event.button !== 0 || putDown) return;
    const from = { x: event.clientX, y: event.clientY };
    const finger = event.pointerId;
    let frame = 0;
    at = from;
    justNow = false;

    function follow(): void {
      frame = requestAnimationFrame(follow);
      const by = pull(at.y, top(), innerHeight);
      if (by) scrollBy(0, by);
      to = landing(asked, at, lays());
    }
    async function lift(): Promise<void> {
      const handle = () =>
        root()?.querySelector(`[data-stage="${CSS.escape(asked.stage)}"]`);
      const was = asked.content ? null : handle()?.getBoundingClientRect().top;
      what = asked;
      justNow = true;
      if (was != null) {
        // The rest folds, and the stage in hand stays under the finger.
        await tick();
        const now = handle()?.getBoundingClientRect().top;
        if (now != null) scrollBy(0, now - was);
      }
      if (what) follow();
    }
    function onmove(e: PointerEvent): void {
      if (e.pointerId !== finger) return;
      at = { x: e.clientX, y: e.clientY };
      if (!what && Math.hypot(at.x - from.x, at.y - from.y) > FAR) void lift();
    }
    function end(land: boolean): void {
      putDown?.();
      const [carried, there] = [what, to];
      what = null;
      to = null;
      if (!carried) return;
      // The click comes right after; the next press is a press again.
      setTimeout(() => {
        justNow = false;
      });
      if (land && there) drop(carried, there);
    }
    const onup = (e: PointerEvent) => {
      if (e.pointerId === finger) end(true);
    };
    const oncancel = (e: PointerEvent) => {
      if (e.pointerId === finger) end(false);
    };
    const onkey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !what) return;
      // Only this ends: a panel that is open stays.
      e.preventDefault();
      e.stopPropagation();
      end(false);
    };
    putDown = () => {
      cancelAnimationFrame(frame);
      removeEventListener('pointermove', onmove);
      removeEventListener('pointerup', onup);
      removeEventListener('pointercancel', oncancel);
      removeEventListener('keydown', onkey, true);
      putDown = null;
    };
    addEventListener('pointermove', onmove);
    addEventListener('pointerup', onup);
    addEventListener('pointercancel', oncancel);
    addEventListener('keydown', onkey, true);
  }

  return {
    get what() {
      return what;
    },
    get to() {
      return to;
    },
    get at() {
      return at;
    },
    get justNow() {
      return justNow;
    },
    start,
    stop() {
      putDown?.();
      what = null;
      to = null;
    },
  };
}
