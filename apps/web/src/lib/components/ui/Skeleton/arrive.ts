/**
 * Shapes become their content (Codex-4mxee.10.18, the owner's Condense).
 *
 * A shape (`Skeleton`) breathes while it waits. Its content lands in its
 * place, and starts as the shape: `settle()` stops each shape where its
 * breath had got to and says where it stood, then `arrive()` marks what
 * landed on one, and `Skeleton`'s arrival rules take it from the shape's
 * colour to its own. Chrome will not start a change on a value a running
 * animation owns, so the breath is stopped first.
 *
 * What lands where no shape stood (a held picture, the title) is left as it
 * is, and so is anything out of view: it is there when scrolled to. What
 * fills a block's box (a card on a card's frame, a player on its stage) is
 * the block, and becomes itself as a whole, its frame with it. A part of a
 * page read on its own (`Awaits`, `part()`) also brings in what lands where
 * no shape stood, from nothing: a part never just appears. A shape
 * that stays a shape (the page's own, where a held one stood) breathes on in
 * step. A part that lands a moment later, within one arrival (one streamed
 * with the page, or a block it replaces), joins the same arrival, in step.
 * Reduce Motion: nothing is marked, the content is simply there.
 *
 * Neither makes the browser style or lay out the page out of turn (each
 * forced pass was measured on the frame that draws the page): `settle()`
 * reads every shape before it writes any, so they are styled once, not once
 * each, and the held page calls it in the frame that draws the page, after
 * the router's work (so it styles only what that frame styles anyway); `arrive()`
 * reads the page's boxes in a ResizeObserver's turn, after the frame has
 * laid the page out, and its marks are styled with that frame.
 */

/** A shape that stood waiting: where, how far its breath had got, and when. */
export interface Stood {
  box: DOMRect;
  /** Its opacity at the handover. */
  at: number;
  /** Its animations' time, for a shape that stays a shape. */
  time: number | null;
  /** Words waited here (a bar); else a block (a frame, a card): its words come in bare. */
  words: boolean;
  /** The arrival's length (ms), from the motion tokens the shape was styled with. */
  span: number;
  /** Not a shape: all of a part in view, where what lands comes in from nothing, as a whole. */
  whole?: boolean;
}

/** What can land on a shape, and what it becomes as: the first met, its insides with it. */
const LANDS = new Set([
  'img',
  'button',
  'p',
  'h2',
  'h3',
  'h4',
  'nav',
  'dd',
  'b',
  'strong',
  'span',
]);
const AS: Record<string, string> = { img: 'picture', button: 'pill' };
const SHAPE = '.skeleton';
/** The kinds that start from the shape's colour; the others come in bare. */
const FROM_SHAPE = new Set(['words', 'pill']);

const overlaps = (a: DOMRect, b: DOMRect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** `box` stands in a block's box (a pixel or two either way) and fills most of it. */
const fills = (box: DOMRect, block: DOMRect) =>
  box.left > block.left - 2 &&
  box.top > block.top - 2 &&
  box.right < block.right + 2 &&
  box.bottom < block.bottom + 2 &&
  box.width * box.height > (block.width * block.height) / 2;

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

/** A shape as read, before it is stopped. */
interface Read {
  shape: HTMLElement;
  running: Animation[];
  box: DOMRect;
  at: number;
  time: CSSNumberish | null | undefined;
  span: number;
}

/** Read the shapes in `scope` (those matching `which`): where each is, and how far its breath has got. */
function readShapes(scope: Element | null | undefined, which = SHAPE): Read[] {
  return [...(scope?.querySelectorAll<HTMLElement>(which) ?? [])].map(
    (shape) => {
      const running = shape.getAnimations();
      const style = getComputedStyle(shape);
      return {
        shape,
        running,
        box: measured.get(shape) ?? shape.getBoundingClientRect(),
        at: Number(style.opacity),
        time: running[0]?.currentTime,
        span: 2 * parseFloat(style.getPropertyValue('--duration-slow')),
      };
    }
  );
}

/** Stop shapes as read where they are, and say where each stood. */
function stop(read: readonly Read[]): Stood[] {
  const stood: Stood[] = [];
  for (const { shape, running, box, at, time, span } of read) {
    // Held at the opacity its breath had reached (what commitStyles() writes).
    shape.style.opacity = String(at);
    for (const animation of running) animation.cancel();
    // A shape still inside the wait's threshold was never seen: nothing becomes from it.
    if (box.width > 0 && box.height > 0 && at > 0)
      stood.push({
        box,
        at,
        time: typeof time === 'number' ? time : null,
        words: shape.classList.contains('skeleton--words'),
        span: span || 0,
      });
  }
  return stood;
}

/** Stop the shapes in `scope` (those matching `which`) where they are, and say where each stood. */
export function settle(
  scope: Element | null | undefined,
  which = SHAPE
): Stood[] {
  // Every shape is read before any is written: a write between two reads
  // would have the next read style the page again.
  return stop(readShapes(scope, which));
}

// One pass a frame for every arrival under way, after the frame has laid the
// page out: a ResizeObserver reports then (a fresh observation always does),
// before the frame is painted. Every arrival reads its boxes before any marks
// anything, so the page is laid out once a frame, not once an arrival. It
// watches the page's root: a part's own (`Awaits`) has no box.
const due = new Set<() => () => void>();
let frames: ResizeObserver | null = null;
function pass(read: () => () => void): void {
  due.add(read);
  frames ??= new ResizeObserver(() => {
    frames?.unobserve(document.documentElement);
    const reads = [...due];
    due.clear();
    for (const write of reads.map((r) => r())) write();
  });
  frames.observe(document.documentElement);
}

/** Let what lands in `content` where a shape stood become itself, starting as that shape. */
export function arrive(
  content: Element | null | undefined,
  stood: readonly Stood[]
): void {
  if (!content || stood.length === 0) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const marked: HTMLElement[] = [];
  let from = 0;
  let next: Element[] = [content];

  // Where it stands, if in view, and the shape it stood on.
  const on = (el: Element) => {
    const box = el.getBoundingClientRect();
    const was =
      box.bottom > 0 && box.top < innerHeight && box.width > 0
        ? stood.find((s) => overlaps(s.box, box))
        : undefined;
    return was && { box, was };
  };

  // One walk, each element once: a shape is not entered (it stays a shape),
  // and a mark takes its insides with it. It reads; what it found is written
  // after every arrival has read.
  const read = () => {
    const roots = next;
    next = [];
    const now = performance.now();
    const late = from ? now - from : 0;
    const shapes: [Element, Stood][] = [];
    const marks: [HTMLElement, Stood][] = [];
    // What holds a shape (a walk enters it, never marks it whole), found once.
    const holds = new Set<Element>();
    for (const root of roots)
      for (const shape of root.querySelectorAll(SHAPE))
        for (
          let el = shape.parentElement;
          el && !holds.has(el);
          el = el.parentElement
        ) {
          holds.add(el);
          if (el === root) break;
        }
    const visit = (el: Element) => {
      if (!(el instanceof HTMLElement) || el.dataset.arrive) return;
      if (el.classList.contains('skeleton')) {
        const was = on(el)?.was;
        if (was?.time != null) shapes.push([el, was]);
        return;
      }
      if (!holds.has(el)) {
        const at = on(el);
        if (
          at &&
          (LANDS.has(el.localName) ||
            at.was.whole ||
            (!at.was.words && fills(at.box, at.was.box)))
        ) {
          marks.push([el, at.was]);
          return;
        }
      }
      for (const child of el.children) visit(child);
    };
    // A root inside another is walked with it; one inside a shape or a mark is not its own.
    for (const root of roots)
      if (
        root.isConnected &&
        !roots.some((other) => other !== root && other.contains(root)) &&
        !root.parentElement?.closest(`${SHAPE}, [data-arrive]`)
      )
        visit(root);

    return () => {
      for (const [shape, was] of shapes)
        for (const animation of shape.getAnimations())
          animation.currentTime = (was.time ?? 0) + late;
      for (const [el, was] of marks) {
        const kind = AS[el.localName] ?? (was.words ? 'words' : 'ink');
        el.dataset.arrive = kind;
        if (FROM_SHAPE.has(kind))
          el.style.setProperty('--skeleton-at', String(was.at));
        if (late > 0) el.style.setProperty('--skeleton-late', `${-late}ms`);
        marked.push(el);
      }

      // The arrival's clock starts in the first frame the page is seen in: what
      // joins later starts that far in, so it all ends together, and is let go
      // then (on the page's timeline, so a slowed playback is followed).
      if (!from) {
        from = now;
        const ends = new Animation(
          new KeyframeEffect(null, null, { duration: stood[0]?.span ?? 0 })
        );
        const done = () => {
          watch.disconnect();
          due.delete(read);
          for (const el of marked) {
            delete el.dataset.arrive;
            el.style.removeProperty('--skeleton-at');
            el.style.removeProperty('--skeleton-late');
          }
        };
        ends.play();
        void ends.finished.then(done, done);
      }
    };
  };

  const watch = new MutationObserver((records) => {
    for (const r of records)
      for (const n of r.addedNodes) if (n instanceof Element) next.push(n);
    pass(read);
  });
  watch.observe(content, { childList: true, subtree: true });
  pass(read);
}

/** Parts of a page read on their own that are in, landed together in a microtask. */
let landing: { root: Element; late: boolean; write: () => void }[] | null =
  null;

/**
 * A part of a page read on its own is in (`Awaits`): its shapes are stopped
 * where their breath had got to, `write` draws it, and what lands where they
 * stood becomes itself, and the rest of it comes in from nothing. One that
 * is in before a shape was seen, in the frame it was asked for (not `late`),
 * is simply there; one that waited as itself (no shape: a plain control)
 * changes in place. Parts that are in together (a read many parts wait on)
 * land together: every one is read before any is written, in the same frame.
 */
export function part(root: Element, late: boolean, write: () => void): void {
  if (!landing) {
    landing = [];
    queueMicrotask(land);
  }
  landing.push({ root, late, write });
}

function land(): void {
  const parts = landing ?? [];
  landing = null;
  const read = parts.map(({ root, late, write }) => ({
    root,
    late,
    write,
    drew: root.firstElementChild !== null && root.querySelector(SHAPE) === null,
    shapes: readShapes(root),
    tokens: getComputedStyle(root).getPropertyValue('--duration-slow'),
  }));
  for (const { root, late, write, drew, shapes, tokens } of read) {
    const stood = stop(shapes);
    write();
    if (drew || (stood.length === 0 && !late)) continue;
    const span = stood[0]?.span ?? 2 * parseFloat(tokens);
    arrive(root, [
      ...stood,
      {
        box: new DOMRect(0, 0, innerWidth, innerHeight),
        at: 0,
        time: null,
        words: false,
        span,
        whole: true,
      },
    ]);
  }
}
