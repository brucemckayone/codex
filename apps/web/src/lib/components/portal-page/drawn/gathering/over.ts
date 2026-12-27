/**
 * The small words of the opening, where the nearest thread passes over them
 * while the opening leaves: dark words on a dark thread. Each has a pale copy
 * in the same place, cut to the thread, so it can be read on the paper and on
 * the thread alike. At rest nothing stands there, and nothing is shown.
 */
import { points } from './lines';
import type { Loose } from './loose';
import type { Box } from './scene';

interface Copy {
  el: HTMLElement;
  clip: SVGClipPathElement;
  path: SVGPathElement;
  box: Box;
}

const SVG = 'http://www.w3.org/2000/svg';

/** For the eye only: nothing in it can be pressed, or is called or marked what the real one is. */
function forTheEye(node: Node): Node {
  const copy = node.cloneNode(true);
  if (!(copy instanceof HTMLElement)) return copy;
  for (const el of [copy, ...copy.querySelectorAll<HTMLElement>('*')])
    for (const name of ['id', 'data-word']) el.removeAttribute(name);
  if (!copy.matches('button, a')) return copy;
  const words = document.createElement('span');
  words.className = copy.className;
  words.replaceChildren(...copy.childNodes);
  return words;
}

/** Whether any of the thread's ink lies in the box. */
export function crosses({ P, half }: Loose, { l, t, r, b }: Box): boolean {
  for (let i = 0; i < points(P); i++) {
    const [x, y, h] = [P[i * 2], P[i * 2 + 1], half[i]];
    if (x > l - h && x < r + h && y > t - h && y < b + h) return true;
  }
  return false;
}

/** `defs`: where the shapes that cut are kept. */
export function makeOver(defs: Element) {
  let copies: Copy[] = [];
  const forget = () => {
    for (const { el, clip } of copies) {
      el.remove();
      clip.remove();
    }
    copies = [];
  };
  return {
    forget,
    /** Writes each of the words again. They stand where `boxOf` says. */
    read(words: readonly HTMLElement[], boxOf: (el: Element) => Box): void {
      forget();
      copies = words.map((own, i) => {
        const clip = document.createElementNS(SVG, 'clipPath');
        const path = document.createElementNS(SVG, 'path');
        clip.id = `gathering-over-${i}`;
        clip.appendChild(path);
        defs.appendChild(clip);
        const el = document.createElement('div');
        el.className = 'over';
        el.hidden = true;
        el.setAttribute('aria-hidden', 'true');
        el.style.clipPath = `url(#${clip.id})`;
        el.replaceChildren(...[...own.childNodes].map(forTheEye));
        const box = boxOf(own);
        path.setAttribute('transform', `translate(${-box.l} ${-box.t})`);
        own.appendChild(el);
        return { el, clip, path, box };
      });
    },
    /** The thread lies here now, `d` around it; null: it is at rest. */
    cut(thread: Loose | null, d: string): void {
      for (const { el, path, box } of copies) {
        const on = !!thread && crosses(thread, box);
        if (on) path.setAttribute('d', d);
        if (el.hidden === on) el.hidden = !on;
      }
    },
  };
}
