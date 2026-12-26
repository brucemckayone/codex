/**
 * A list drawn again is seen to change: what goes fades where it stood, the
 * rest close the gap, and what comes fades in where it will stand. For a
 * choice somebody made; while they type, a list that moves at every letter is
 * only in the way (`calm`).
 *
 * Only what is on the screen moves, and only by transform and opacity. An
 * item says who it is with `data-id`; the same one can stand on the page more
 * than once. Call it while the page is made.
 */
import { untrack } from 'svelte';
import { reducedMotion } from '$lib/motion/view-transition';

const MOVE = { duration: 420, easing: 'cubic-bezier(.22,.9,.24,1)' };
const GHOSTS = 24;

interface Seen {
  el: HTMLElement;
  box: DOMRect;
}

function itemsIn(host: HTMLElement): Map<string, HTMLElement> {
  const out = new Map<string, HTMLElement>();
  const times = new Map<string, number>();
  for (const el of host.querySelectorAll<HTMLElement>('[data-id]')) {
    const id = el.dataset.id ?? '';
    const n = times.get(id) ?? 0;
    times.set(id, n + 1);
    out.set(`${id}|${n}`, el);
  }
  return out;
}

const isSeen = (box: DOMRect) =>
  box.width > 0 &&
  box.bottom > 0 &&
  box.top < innerHeight &&
  box.right > 0 &&
  box.left < innerWidth;

/** What is on the screen now, and where. */
function look(host: HTMLElement): Map<string, Seen> {
  const seen = new Map<string, Seen>();
  for (const [key, el] of itemsIn(host)) {
    const box = el.getBoundingClientRect();
    if (isSeen(box)) seen.set(key, { el, box });
  }
  return seen;
}

/** What has gone stands where it stood, out of everybody's way, and fades. */
function fade(host: HTMLElement, gone: readonly Seen[]) {
  if (gone.length === 0) return;
  const at = host.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'fl-go';
  layer.inert = true;
  layer.setAttribute('aria-hidden', 'true');
  for (const { el, box } of gone.slice(0, GHOSTS)) {
    const ghost = el.cloneNode(true) as HTMLElement;
    for (const named of [ghost, ...ghost.querySelectorAll('[id]')])
      named.removeAttribute('id');
    for (const marked of [
      ghost,
      ...ghost.querySelectorAll<HTMLElement>(
        '[data-id],[data-travels],[data-play-id]'
      ),
    ]) {
      delete marked.dataset.id;
      delete marked.dataset.travels;
      delete marked.dataset.playId;
    }
    Object.assign(ghost.style, {
      position: 'absolute',
      margin: '0',
      left: `${box.left - at.left}px`,
      top: `${box.top - at.top}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    });
    layer.appendChild(ghost);
  }
  host.appendChild(layer);
  const end = () => layer.remove();
  layer
    .animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 170,
      easing: 'cubic-bezier(.4,0,1,1)',
      fill: 'forwards',
    })
    .finished.then(end, end);
}

function play(host: HTMLElement, was: ReadonlyMap<string, Seen>) {
  const now = itemsIn(host);
  let moved = 0;
  for (const [key, el] of now) {
    const box = el.getBoundingClientRect();
    const before = was.get(key)?.box;
    if (!before && !isSeen(box)) continue;
    const dx = before ? before.left - box.left : 0;
    const dy = before ? before.top - box.top : 0;
    const sameSize =
      before && Math.abs(1 - before.width / (box.width || 1)) <= 0.15;
    if (before && sameSize && Math.abs(dy) <= innerHeight) {
      if (Math.abs(dx) + Math.abs(dy) <= 1) continue;
      el.animate(
        [{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }],
        { ...MOVE, delay: 50 + Math.min(moved++ * 14, 140), fill: 'backwards' }
      );
    } else if (isSeen(box)) {
      el.animate(
        [
          { opacity: 0, transform: 'scale(.97)' },
          { opacity: 1, transform: 'none' },
        ],
        {
          duration: 260,
          delay: was.size > 0 ? 170 : 0,
          easing: 'cubic-bezier(0,0,.2,1)',
          fill: 'backwards',
        }
      );
    }
  }
  fade(
    host,
    [...was].flatMap(([key, seen]) => (now.has(key) ? [] : [seen]))
  );
}

/** After this a press has nothing to do with what changes, and they may be elsewhere on the page. */
const STILL_THEIRS_MS = 4000;

/** Where everything stood as they pressed, and where its list did. */
interface Pressed {
  seen: Map<string, Seen>;
  host: DOMRect;
  at: number;
}

/** The same places on the screen as it is now: they can have scrolled while the page was on its way. */
function placesNow({ seen, host: then }: Pressed, now: DOMRect) {
  const dx = now.left - then.left;
  const dy = now.top - then.top;
  return new Map(
    [...seen].map(([key, { el, box }]) => [
      key,
      { el, box: new DOMRect(box.x + dx, box.y + dy, box.width, box.height) },
    ])
  );
}

/**
 * Where each stood is read as they press, and at Back. Not in `$effect.pre`:
 * with Svelte's async mode, which this app has, a list is drawn again before
 * that runs. It read the new places, and nothing was ever seen to move.
 *
 * @param host - What the list is drawn in.
 * @param choice - What was chosen, as one string: a change of it is seen.
 * @param calm - True while a change is not to be seen (they are typing).
 */
export function closesUp(
  host: () => HTMLElement | null | undefined,
  choice: () => string,
  calm: () => boolean = () => false
): void {
  let pressed: Pressed | null = null;
  let stood: string | null = null;
  $effect(() => {
    const note = () => {
      const el = host();
      pressed =
        el && typeof el.animate === 'function' && !reducedMotion()
          ? {
              seen: look(el),
              host: el.getBoundingClientRect(),
              at: performance.now(),
            }
          : null;
    };
    addEventListener('click', note, { capture: true });
    addEventListener('popstate', note, { capture: true });
    return () => {
      removeEventListener('click', note, { capture: true });
      removeEventListener('popstate', note, { capture: true });
    };
  });
  $effect(() => {
    const next = choice();
    // Asked again with the same answer: Kit writes the address anew as a sheet's
    // step is taken back. The places are kept for the change that follows.
    if (next === stood) return;
    untrack(() => {
      const el = host();
      const was = pressed;
      const first = stood === null;
      stood = next;
      pressed = null;
      if (first || !el || !was || calm()) return;
      if (performance.now() - was.at > STILL_THEIRS_MS) return;
      play(el, placesNow(was, el.getBoundingClientRect()));
    });
  });
}
