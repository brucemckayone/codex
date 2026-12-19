/**
 * Shapes become their content (Codex-4mxee.10.18, the owner's Condense).
 *
 * A shape (`Skeleton`) breathes while it waits. Its content lands in its
 * place, and starts as the shape: `settle()` stops each shape where its
 * breath had got to and says where it stood, then `arrive()` marks what
 * landed on one, and `Skeleton`'s arrival rules take it from the shape's
 * colour to its own. Chrome will not start a change on a value a running
 * animation owns, so the breath is committed and cancelled first.
 *
 * What lands where no shape stood (a held picture, the title) is left as it
 * is, and so is anything out of view: it is there when scrolled to. A shape
 * that stays a shape (the page's own, where a held one stood) breathes on in
 * step. A part that lands a moment later, within one arrival (one streamed
 * with the page, or a block it replaces), joins the same arrival, in step.
 * Reduce Motion: nothing is marked, the content is simply there.
 */

/** A shape that stood waiting: where, how far its breath had got, and when. */
export interface Stood {
  box: DOMRect;
  /** Its opacity at the handover. */
  at: number;
  /** Its animations' time, for a shape that stays a shape. */
  time: number | null;
  /** Words waited here (a bar); else a block (a frame, a card): its words take their colour, bare. */
  words: boolean;
}

/** What can land on a shape, and what it becomes as: the first met, its insides with it. */
const LANDS = 'img, button, p, h2, h3, h4, nav, dd, b, strong, span';
const AS: Record<string, string> = { img: 'picture', button: 'pill' };
const SHAPE = '.skeleton';

const overlaps = (a: DOMRect, b: DOMRect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const isArrival = (a: Animation) =>
  a instanceof CSSAnimation && a.animationName.startsWith('skeleton-');

// Boxes measured ahead (`measure`), so a handover reads no layout.
const measured = new WeakMap<Element, DOMRect>();

/**
 * Measure the shapes in `scope` now, for a handover later that must not lay
 * the page out (the held page: its boxes never move, as its grow is a clip).
 */
export function measure(scope: Element | null | undefined): void {
  for (const shape of scope?.querySelectorAll(SHAPE) ?? [])
    measured.set(shape, shape.getBoundingClientRect());
}

/** Stop the shapes in `scope` (those matching `which`) where they are, and say where each stood. */
export function settle(
  scope: Element | null | undefined,
  which = SHAPE
): Stood[] {
  const shapes = [...(scope?.querySelectorAll<HTMLElement>(which) ?? [])];
  const boxes = shapes.map(
    (shape) => measured.get(shape) ?? shape.getBoundingClientRect()
  );
  const stood: Stood[] = [];
  shapes.forEach((shape, i) => {
    const box = boxes[i];
    if (!box || box.width === 0 || box.height === 0) return;
    const running = shape.getAnimations();
    const time = running[0]?.currentTime;
    for (const animation of running) animation.commitStyles();
    for (const animation of running) animation.cancel();
    const at = shape.style.opacity === '' ? 1 : Number(shape.style.opacity);
    // A shape still inside the wait's threshold was never seen: nothing becomes from it.
    if (at > 0)
      stood.push({
        box,
        at,
        time: typeof time === 'number' ? time : null,
        words: shape.classList.contains('skeleton--words'),
      });
  });
  return stood;
}

/** Let what lands in `content` where a shape stood become itself, starting as that shape. */
export function arrive(
  content: Element | null | undefined,
  stood: readonly Stood[]
): void {
  if (!content || stood.length === 0) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // The arrival's clock starts in the first frame the page is seen in.
  let from = 0;
  const on = (el: Element) => {
    const box = el.getBoundingClientRect();
    return box.bottom > 0 && box.top < innerHeight && box.width > 0
      ? stood.find((s) => overlaps(s.box, box))
      : undefined;
  };

  // Every box is read before anything is written: one layout, not one a mark.
  const land = (roots: Element[]) => {
    from ||= performance.now();
    const late = performance.now() - from;
    const shapes: [Element, Stood][] = [];
    const marks: [HTMLElement, Stood][] = [];
    for (const root of roots) {
      for (const el of [root, ...root.querySelectorAll(`${SHAPE}, ${LANDS}`)]) {
        if (!(el instanceof HTMLElement)) continue;
        if (el.matches(SHAPE)) {
          const was = on(el);
          if (was?.time != null) shapes.push([el, was]);
        } else if (
          el.matches(LANDS) &&
          !el.closest(`${SHAPE}, [data-arrive]`) &&
          !el.querySelector(SHAPE) &&
          !marks.some(([m]) => m.contains(el))
        ) {
          const was = on(el);
          if (was) marks.push([el, was]);
        }
      }
    }
    for (const [shape, was] of shapes)
      for (const animation of shape.getAnimations())
        animation.currentTime = (was.time ?? 0) + late;
    for (const [el, was] of marks) {
      el.dataset.arrive = AS[el.localName] ?? (was.words ? 'words' : 'ink');
      el.style.setProperty('--skeleton-at', String(was.at));
      if (late > 0) el.style.setProperty('--skeleton-late', `${-late}ms`);
    }
    // Let go when its arrival ends (its own end, so a slowed playback is followed).
    for (const [el] of marks) {
      const running = el.getAnimations({ subtree: true }).filter(isArrival);
      void Promise.allSettled(running.map((a) => a.finished)).then(() => {
        delete el.dataset.arrive;
        el.style.removeProperty('--skeleton-at');
        el.style.removeProperty('--skeleton-late');
      });
    }
  };

  // Marked in the next frame, before it is painted: its boxes are read with
  // the layout that frame does anyway, never forced inside the router's task.
  // What lands within one arrival joins it, a pass a frame.
  let next: Element[] = [content];
  let frame = 0;
  const pass = () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      const roots = next.filter((root) => root.isConnected);
      next = [];
      land(roots);
    });
  };
  const watch = new MutationObserver((records) => {
    for (const r of records)
      for (const n of r.addedNodes) if (n instanceof Element) next.push(n);
    pass();
  });
  watch.observe(content, { childList: true, subtree: true });
  pass();
  requestAnimationFrame(() => {
    const slow = parseFloat(
      getComputedStyle(content).getPropertyValue('--duration-slow')
    );
    const span = new Animation(
      new KeyframeEffect(null, null, { duration: (slow || 0) * 2 })
    );
    span.play();
    void span.finished.then(() => watch.disconnect());
  });
}
