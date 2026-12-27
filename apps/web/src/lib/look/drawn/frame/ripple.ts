/**
 * Search opens as a circle of the page's own paper, from the middle of the
 * button that was pressed to past the furthest corner, with one drawn ring a
 * little ahead of it, as a ripple has. Closing is the same circle going back,
 * and one that is closed while it is still opening turns round from where it is.
 */
import type { SearchMotion } from '$lib/components/search/search-motion';
import { arc, stroke } from '../draw/pen';

const OUT_MS = 420;
const BACK_MS = 280;
const EASE = 'cubic-bezier(.3,.5,.3,1)';
const SVG = 'http://www.w3.org/2000/svg';

type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

/** The middle of the button, and how far it is from there to past the screen's furthest corner. */
export function circleOf(
  button: Box,
  screen: Box
): { x: number; y: number; far: number } {
  const x = button.left + button.width / 2;
  const y = button.top + button.height / 2;
  const across = Math.max(x - screen.left, screen.left + screen.width - x);
  const down = Math.max(y - screen.top, screen.top + screen.height - y);
  return { x, y, far: Math.hypot(across, down) + 8 };
}

/** The one that is running, and how far out it is. */
let live: { screen: HTMLElement; far: () => number; end: () => void } | null =
  null;

function run(
  screen: HTMLElement,
  button: Element,
  opening: boolean
): Promise<void> {
  // The sign in it, where it has one: a button in the panel is a wide row.
  const middle = button.querySelector('svg') ?? button;
  const box = screen.getBoundingClientRect();
  const { x, y, far } = circleOf(middle.getBoundingClientRect(), box);
  const was = live?.screen === screen ? Math.min(live.far(), far) : null;
  live?.end();
  const from = was ?? (opening ? 0 : far);
  const to = opening ? far : 0;
  // Part of the way takes part of the time.
  const duration =
    (opening ? OUT_MS : BACK_MS) * Math.max(0.35, Math.abs(to - from) / far);

  const at = `at ${(x - box.left).toFixed(1)}px ${(y - box.top).toFixed(1)}px`;
  const circle = screen.animate(
    [
      { clipPath: `circle(${from}px ${at})` },
      { clipPath: `circle(${to}px ${at})` },
    ],
    { duration, easing: EASE, fill: 'both' }
  );
  // The words come in once there is room for them, and are gone before it is small.
  const words = [...screen.children].map((el) =>
    el.animate(
      opening
        ? [{ opacity: 0 }, { opacity: 1, offset: 0.45 }, { opacity: 1 }]
        : [{ opacity: 1 }, { opacity: 0, offset: 0.6 }, { opacity: 0 }],
      { duration, fill: 'both' }
    )
  );

  const ring = document.createElementNS(SVG, 'svg');
  const line = ring.appendChild(document.createElementNS(SVG, 'path'));
  ring.setAttribute('class', 'dr-ripple');
  ring.setAttribute('aria-hidden', 'true');
  screen.insertAdjacentElement('afterend', ring);

  const now = () =>
    from + (to - from) * (circle.effect?.getComputedTiming().progress ?? 1);
  const end = () => {
    ring.remove();
    for (const one of [circle, ...words]) one.cancel();
    if (live?.end === end) live = null;
  };
  live = { screen, far: now, end };

  // Drawn again by the pen for each frame: scaled, the line would grow from a
  // hair to a rope. It swells by the angle, so it is one ring all the way.
  const draw = () => {
    if (!ring.isConnected) return;
    const r = now();
    line.setAttribute(
      'd',
      stroke(
        arc(x, y, r + 6 + (18 * r) / far, 0, 1, {
          n: 96,
          wobble: 0.011,
          seed: 3,
        }),
        {
          w: 3,
          seed: 4,
          swell: 0.55,
          taper: 0,
          every: Math.max(8, r * 0.45),
          places: 1,
        }
      )
    );
    ring.style.opacity = Math.max(0, 1 - (r / far) ** 1.6).toFixed(3);
    requestAnimationFrame(draw);
  };
  draw();

  // Turned round before it was done: this half has nothing more to say.
  return new Promise((done) => {
    circle.finished.then(
      () => {
        if (opening) {
          end();
          done();
          return;
        }
        // Gone: the screen is put away first, then the circle let go, so it
        // never shows whole for a frame.
        done();
        requestAnimationFrame(end);
      },
      () => {}
    );
  });
}

export const ripple: SearchMotion = {
  open: (screen, from) => void run(screen, from, true),
  close: (screen, to) => run(screen, to, false),
};
