/**
 * Reads a visitor's Explore: where its words, its pictures and the places its
 * rows leave are, in page pixels from its own top. Nothing here decides
 * anything (`./lay`).
 */
import type { Box } from '../land/boxes';
import type { Edges } from '../land/layout';
import { linesIn } from '../land/lines';
import type { Measured, Passed } from './lay';

/** Every word in the list. */
const LIST =
  '.xp-l :is(h2, h3, p, .cd__m, .cd__how), .xp-l :is(.xv-h, .xv-tp, .xv-join, .xp-r) a:not(.cd__a), .xp-l .xv-all, .xp-l .fl-m button';
const TOP = '.xv-top h1 span, .xv-say, .xv-t > *';
const END = '.xv-come :is(h2, p, a, button)';
/** Whole things, not words: their own box is where they are. */
const WHOLE = '.dr-btn, .fl-q, .fl-b, .ink-edge, .cd__p';
const HEADS =
  '.xv-h, .xp-r > header, .xp-r > .fl-un, .xv-by, .fl-long > .fl-un';
const ROWS = '.xv-r, .xp-g';
const PICTURES = '.xp-l :is(.cd__p, .xv-by .ink-edge)';

/** One box round them all; null round none. */
const around = (boxes: readonly Box[]): Edges | null =>
  boxes.length
    ? {
        l: Math.min(...boxes.map(([x]) => x)),
        t: Math.min(...boxes.map(([, y]) => y)),
        r: Math.max(...boxes.map(([x, , w]) => x + w)),
        b: Math.max(...boxes.map(([, y, , h]) => y + h)),
      }
    : null;

/** The foot comes after the page, and lies on the same drawing. */
const foot = () => document.querySelector<HTMLElement>('.vf');

export function measurer(root: HTMLElement) {
  const { every, one, linesOf, wholeOf, wordsIn, rectOf, edgesOf } = linesIn(
    root,
    WHOLE
  );
  /** Not one that is put away on this window. */
  const seen = (element: HTMLElement) => element.offsetWidth > 0;

  /** A row that wraps is as many rows as it has lines, each with its own place for the water. */
  function rowsOf(row: HTMLElement): Passed[] {
    const items = [...row.children].filter(
      (item): item is HTMLElement => item instanceof HTMLElement && seen(item)
    );
    if (!items.length) return [];
    if (getComputedStyle(row).display === 'grid') {
      const { t, b } = edgesOf(row);
      return [{ t, b, x: null, under: true }];
    }
    const lines: HTMLElement[][] = [];
    for (const item of items) {
      const line = lines[lines.length - 1];
      if (line && Math.abs(line[0].offsetTop - item.offsetTop) < 4)
        line.push(item);
      else lines.push([item]);
    }
    const whole = edgesOf(row);
    return lines.map((line) => {
      const boxes = line.map(edgesOf);
      const t = Math.min(...boxes.map((box) => box.t));
      const b = Math.max(...boxes.map((box) => box.b));
      // A topic's words, with a line of their own on a narrow window.
      if (line.length === 1 && line[0].matches('.xv-tp'))
        return { t, b, x: null, head: words(line[0]) ?? boxes[0] };
      const at = line.findIndex(
        (item, i) =>
          i > 0 && Number.parseFloat(getComputedStyle(item).marginLeft) > 1
      );
      if (at > 0) return { t, b, x: (boxes[at - 1].r + boxes[at].l) / 2 };
      // Not as far as its place: past the last of them, if there is room.
      const last = boxes[boxes.length - 1].r;
      return { t, b, x: last + 90 < whole.r ? last + 60 : null };
    });
  }
  /** Round the words in it, or of it. */
  function words(element: HTMLElement): Edges | null {
    const said = element.matches('h2, h3')
      ? [element]
      : [...element.querySelectorAll<HTMLElement>('h2, h3, p, a')];
    return around(said.filter(seen).flatMap(wholeOf));
  }

  return {
    /** Where the page's own top is in the document. */
    top: () => root.getBoundingClientRect().top + window.scrollY,
    /** How much of the page under this one the drawing goes on beneath. */
    foot: () => foot()?.offsetHeight ?? 0,

    /** Null when a part the water hangs from is not there. */
    page(): Measured | null {
      const corner = root.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const phone = !matchMedia('(min-width: 43.76rem)').matches;
      const mark = phone
        ? document.querySelector('.vb .dr-me .dr-mark')
        : one('.xv-mark');
      const last = wordsIn('.xv-come h2');
      const halves = every('.xv-top h1 span').flatMap(
        (half) => around(wholeOf(half)) ?? []
      );
      if (!mark || !last || !halves.length) return null;
      const lies = mark.getBoundingClientRect();
      const find = one('.xv-find');
      const dusk = one('.xv-night');
      const first =
        dusk &&
        [...dusk.querySelectorAll<HTMLElement>('h2, p')].flatMap(wholeOf)[0];
      const night = dusk && edgesOf(dusk);
      const topics = every('.xv-t').flatMap((topic) => {
        const said = [...topic.querySelectorAll<HTMLElement>(':scope > *')];
        return around(said.filter(seen).flatMap(wholeOf)) ?? [];
      });
      const passed = every(`:is(${HEADS}), :is(${ROWS})`)
        .filter(seen)
        .flatMap((part): Passed[] => {
          if (part.matches(ROWS)) return rowsOf(part);
          const { t, b } = edgesOf(part);
          return [{ t, b, x: null, head: words(part) ?? edgesOf(part) }];
        })
        .sort((a, b) => a.t - b.t);
      return {
        vw,
        vh: window.innerHeight,
        H: root.offsetHeight + (foot()?.offsetHeight ?? 0),
        phone,
        narrow: !matchMedia('(min-width: 64rem)').matches,
        mark: {
          l: lies.left - corner.left,
          t: lies.top - corner.top,
          r: lies.right - corner.left,
          b: lies.bottom - corner.top,
        },
        halves,
        say: wordsIn('.xv-say')?.b ?? 0,
        topics,
        find: find && {
          t: rectOf(find).y,
          b: rectOf(find).y + rectOf(find).h,
        },
        passed,
        night: night && {
          t: night.t,
          b: night.b,
          words: first?.[1] ?? night.t,
        },
        dark: document.documentElement.dataset.theme === 'dark',
        last: last.t,
        boxes: [
          ...every(`${TOP}, ${LIST}`).filter(seen).flatMap(wholeOf),
          ...every(PICTURES)
            .filter(seen)
            .map((picture): Box => {
              const { x, y, w, h } = rectOf(picture);
              return [x + 7, y + 7, w - 14, h - 14];
            }),
        ],
      };
    },

    /** Every line of words, and every card. While the finding line stays at the top it is on paper of its own. */
    quiet(): { words: Box[]; cards: Box[] } {
      const line = one('.xv-find:not([data-stuck])');
      const said = [
        ...every(`${TOP}, ${LIST}, ${END}`),
        ...(line
          ? line.querySelectorAll<HTMLElement>(
              '.xp-c a, .xp-c .xp-0, .fl-q, .fl-b'
            )
          : []),
        ...document.querySelectorAll<HTMLElement>(
          '.vb :is(.dr-me span, nav a), .vb .dr-burger, .vf :is(a, p)'
        ),
      ];
      return {
        words: said.filter(seen).flatMap(linesOf),
        cards: every('.xp-l li:not(.xv-tp, .xv-join)')
          .filter(seen)
          .map((card) => {
            const { x, y, w, h } = rectOf(card);
            return [x, y, w, h];
          }),
      };
    },
  };
}

export type Measurer = ReturnType<typeof measurer>;
