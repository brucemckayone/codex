/**
 * Begin is a button: it lifts under the pointer, goes down when it is
 * pressed, a ring runs out from it over the whole page, and then the page
 * goes. As the prototype has it (the end of `front/elements/page.js`).
 *
 * It listens on the part round it, never on the button: somebody who signs in
 * elsewhere has another one put in its place.
 */
import type { Point } from './boxes';
import type { Rect } from './layout';

/** How long the ring runs before the page goes, in milliseconds. */
const RING = 520;
const AT_ONCE = 90;

export interface Lifted {
  /** How far it has lifted, how far it is pushed in, and where the pointer is. */
  button: [number, number, number, number];
  /** Where it was pressed, how long ago, and how strong the ring still is. */
  ring: [number, number, number, number];
}

interface BeginAsk {
  gone: AbortSignal;
  still: boolean;
  /** The page's corner, in the window. */
  corner: () => { x: number; y: number };
  /** Something moves: draw. */
  wake: () => void;
  /** The drawing is there to show it. */
  drawn: () => boolean;
}

export function beginButton(part: HTMLElement, ask: BeginAsk) {
  const { gone: signal, still, corner, wake, drawn } = ask;
  let over = false;
  let down = false;
  let at: Point | null = null;
  let hit: { at: Point; when: number } | null = null;
  let lift = 0;
  let sink = 0;
  let from: Point | null = null;
  /** Its ring is running, and then it goes. */
  let leaving = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const button = (target: EventTarget | null) =>
    target instanceof Element
      ? target.closest<HTMLElement>('.fp-begin__b')
      : null;
  const here = (event: MouseEvent): Point => {
    const { x, y } = corner();
    return [event.clientX - x, event.clientY - y];
  };
  const rest = () => {
    leaving = false;
    down = false;
    hit = null;
    over = false;
    wake();
  };

  part.addEventListener(
    'pointerover',
    (event) => {
      if (!button(event.target)) return;
      over = event.pointerType !== 'touch';
      at = here(event);
      wake();
    },
    { signal }
  );
  part.addEventListener(
    'pointermove',
    (event) => {
      if (button(event.target)) at = here(event);
    },
    { signal, passive: true }
  );
  part.addEventListener(
    'pointerout',
    (event) => {
      const it = button(event.target);
      if (!it || button(event.relatedTarget) === it) return;
      over = it.matches(':focus-visible');
      if (over) at = null;
      if (!leaving) down = false;
      wake();
    },
    { signal }
  );
  part.addEventListener(
    'focusin',
    (event) => {
      if (button(event.target)?.matches(':focus-visible')) {
        over = true;
        at = null;
      }
      wake();
    },
    { signal }
  );
  part.addEventListener(
    'focusout',
    () => {
      over = false;
      if (!leaving) down = false;
      wake();
    },
    { signal }
  );
  part.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button || !button(event.target)) return;
      at = here(event);
      down = true;
      wake();
    },
    { signal }
  );
  for (const up of ['pointerup', 'pointercancel'] as const)
    window.addEventListener(
      up,
      () => {
        if (leaving || !down) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (leaving) return;
          down = false;
          wake();
        }, 60);
      },
      { signal }
    );
  part.addEventListener(
    'click',
    (event) => {
      const it = button(event.target);
      const own =
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0;
      if (!it || own || !drawn()) return;
      // The second press is ours, below: it goes on to whoever follows links.
      if (leaving && !event.isTrusted) return;
      if (leaving) return event.preventDefault();
      const box = it.getBoundingClientRect();
      const { x, y } = corner();
      const where: Point = event.detail
        ? here(event)
        : [box.left - x + box.width / 2, box.top - y + box.height * 0.4];
      at = where;
      hit = { at: where, when: performance.now() };
      down = true;
      wake();
      clearTimeout(timer);
      // A button joins at once, and the ring runs while it does.
      if (!(it instanceof HTMLAnchorElement)) {
        timer = setTimeout(() => {
          down = false;
          wake();
        }, RING);
        return;
      }
      event.preventDefault();
      leaving = true;
      timer = setTimeout(
        () => {
          it.click();
          leaving = false;
          down = false;
        },
        still ? AT_ONCE : RING
      );
    },
    { signal }
  );
  // Back to a page the browser kept as it was.
  window.addEventListener('pageshow', rest, { signal });
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });

  /** A moment later: `box` is where it stands. */
  return (box: Rect, dt: number): Lifted => {
    const go = (a: number, b: number, rate: number) =>
      a + (b - a) * Math.min(1, dt * rate);
    const to: Point = at ?? [box.x + box.w / 2, box.y + box.h * 0.4];
    if (still) {
      lift = over || down ? 1 : 0;
      sink = down ? 1 : 0;
    } else {
      lift = go(lift, over ? 1 : 0, 9);
      sink = go(sink, down ? 1 : 0, down ? 34 : 11);
    }
    from =
      !from || lift < 0.03
        ? [...to]
        : [go(from[0], to[0], 10), go(from[1], to[1], 10)];
    const age = hit ? (performance.now() - hit.when) / 1000 : 9;
    return {
      button: [lift, sink, from[0], from[1]],
      ring:
        hit && age < 1.3 && !still
          ? [...hit.at, age, Math.min(1, Math.max(0, (1.3 - age) / 0.5))]
          : [0, 0, 0, 0],
    };
  };
}
