/**
 * Touch one of the loose lines of the opening, and it says which practice it
 * is. A finger down: the line gathers weight and colour under it at once.
 * Lifted: the colour runs out along the line, and its name is written on it,
 * riding the curve. With a mouse it is enough to point.
 */
import type { GatheringColours } from './colours';
import { clamp, ease, heightAt, ink, mix, type Point, points } from './lines';
import { away, type Loose } from './loose';
import type { Sheet } from './place';

/** Left, top, right, bottom, on the page: where words are, that no name may cover. */
export type Block = readonly [number, number, number, number];
/** What each practice is called, the longer way first. */
export type Names = readonly (readonly string[])[];

const YOU = ['This one is you.'];
/** How long a name stays when nothing holds it there. */
export const STAYS = 6000;
/** The space the name has at each end of its stretch. */
const ENDS = 22;

export interface NamingOf {
  /** The drawing the lines are in, with its own `.lit`, `.spoken` and gradient. */
  held: SVGSVGElement;
  /** Says it aloud. */
  heard: HTMLElement;
  colours: GatheringColours;
  signal: AbortSignal;
  still: () => boolean;
  wake: () => void;
}
export interface Field {
  sheet: Sheet;
  lines: readonly Loose[];
  names: Names;
  blocks: readonly Block[];
}
interface Stretch {
  from: number;
  to: number;
  /** Written in the line itself, which is broad enough there. */
  inside: boolean;
  side: -1 | 0 | 1;
  off: number;
  cost: number;
}

export function makeNaming(of: NamingOf) {
  const { held, heard, colours: T, signal, still, wake } = of;
  const lit = held.querySelector<SVGPathElement>('.lit');
  const name = held.querySelector<SVGTextElement>('.spoken');
  const said = held.querySelector<SVGTextPathElement>('.spoken textPath');
  const ride = held.querySelector<SVGPathElement>('.ride');
  const glow = held.querySelector<SVGRadialGradientElement>('radialGradient');
  const ruler = document.createElement('canvas').getContext('2d');

  let field: Field | null = null;
  let id = -1;
  let at: Point = [0, 0];
  /** Held under a finger, or running out along the line; `led`: it was held first. */
  let how: '' | 'hold' | 'run' = '';
  let led = false;
  let since = 0;
  let next = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  signal.addEventListener('abort', () => clearTimeout(timer));

  /**
   * Where a name can ride: written in a line that is broad enough, or just
   * above or below one that is not, clear of the words and of the other lines.
   * `top` and `bottom`: what of the page is on the screen.
   */
  function stretchOf(
    own: Loose,
    long: number,
    tall: number,
    [top, bottom]: Point
  ): Stretch | null {
    if (!field) return null;
    const { sheet, blocks, lines } = field;
    const { W, phone } = sheet;
    const { P, half } = own;
    const n = points(P);
    const gap = phone ? 7 : 11;
    const room = long * 1.08 + ENDS;
    /** What it costs to write there: a word covered, another line crossed, or off the screen. */
    const costAt = (q: number, side: -1 | 0 | 1): number => {
      const x = P[q * 2];
      const y = P[q * 2 + 1] + side * (half[q] + gap + tall / 3);
      let cost =
        x < 14 || x > W - 14 || y < top + 8 || y > bottom - 8 ? 4000 : 0;
      if (!side) return cost;
      if (
        blocks.some(
          ([l, t, r, b]) => x > l - 12 && x < r + 12 && y > t - 5 && y < b + 5
        )
      )
        cost += 900;
      for (const other of lines) {
        if (other === own) continue;
        const there = heightAt(other.P, x);
        if (there === null) continue;
        const last = other.half.length - 1;
        const from = other.P[0];
        const wide =
          other.half[
            Math.round(last * clamp((x - from) / (other.P[last * 2] - from)))
          ];
        if (Math.abs(there - y) < wide + tall * 0.75) cost += 700;
      }
      return cost;
    };
    let best: Stretch | null = null;
    for (let i = 0; i < n - 2; i++) {
      let j = i;
      let far = 0;
      let thinnest = Infinity;
      while (j < n - 1 && far < room) {
        far += Math.hypot(P[j * 2 + 2] - P[j * 2], P[j * 2 + 3] - P[j * 2 + 1]);
        thinnest = Math.min(thinnest, half[j]);
        j++;
      }
      if (far < room) break;
      const inside = thinnest > tall * 0.85;
      const middle = (i + j) >> 1;
      const near = Math.hypot(P[middle * 2] - at[0], P[middle * 2 + 1] - at[1]);
      const slope = Math.abs(P[j * 2 + 1] - P[i * 2 + 1]);
      const steep = inside ? 0.2 : phone ? 1.6 : 0.5;
      const base = near * (phone ? 0.3 : 1) + slope * steep;
      for (const side of inside ? ([0] as const) : ([-1, 1] as const)) {
        let cost = base + (side > 0 ? 60 : 0);
        for (let q = i; q <= j && cost < (best?.cost ?? Infinity); q += 2)
          cost += costAt(q, side);
        if (cost >= (best?.cost ?? Infinity)) continue;
        const off = side > 0 ? gap + tall * 0.72 : side ? -gap : tall * 0.32;
        best = { from: i, to: j, inside, side, off, cost };
      }
    }
    return best;
  }

  /** The words ride a smoother course than the hand's, or the letters would jostle. */
  function rideOf({ P, half }: Loose, { from, to, side, off }: Stretch) {
    const last = points(P) - 1;
    const mean = (j: number): Point => {
      let x = 0;
      let y = 0;
      const a = Math.max(0, j - 5);
      const b = Math.min(last, j + 5);
      for (let q = a; q <= b; q++) {
        x += P[q * 2];
        y += P[q * 2 + 1];
      }
      return [x / (b - a + 1), y / (b - a + 1)];
    };
    const out: string[] = [];
    for (let j = from; j <= to; j += 3) {
      const [x, y] = mean(j);
      const a = mean(Math.max(0, j - 4));
      const b = mean(Math.min(last, j + 4));
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const o = off + side * half[j];
      out.push(
        `${(x - ((b[1] - a[1]) / long) * o).toFixed(1)} ${(y + ((b[0] - a[0]) / long) * o).toFixed(1)}`
      );
    }
    return `M${out.join('L')}`;
  }

  function light(which: number, where: Point, by: 'hold' | 'run'): void {
    if (!lit || !glow) return;
    led = by === 'run' && how === 'hold';
    id = which;
    at = where;
    how = by;
    since = performance.now();
    lit.style.transition = 'none';
    lit.style.opacity = '1';
    glow.setAttribute('cx', String(at[0]));
    glow.setAttribute('cy', String(at[1]));
    // You turn red. A practice turns dark.
    for (const stop of glow.children)
      stop.setAttribute('stop-color', id ? T.you : T.line);
    wake();
  }
  function hush(): void {
    clearTimeout(timer);
    id = -1;
    how = '';
    name?.classList.remove('on');
    if (lit) {
      lit.style.transition = '';
      lit.style.opacity = '0';
    }
  }
  const later = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(hush, ms);
  };

  /** Says the name of a line, from where it was touched. `screen`: the top and the bottom of what can be seen. */
  function say(which: number, where: Point, screen: Point): void {
    clearTimeout(timer);
    if (id === which && how === 'run') return;
    const own = field?.lines[which];
    if (!own || !name || !said || !ride || !ruler) return;
    const texts = own.who < 0 ? YOU : (field?.names[own.who] ?? []);
    const { fontSize, fontFamily } = getComputedStyle(name);
    const tall = Number.parseFloat(fontSize);
    ruler.font = `italic ${tall}px ${fontFamily}`;
    at = where;
    let best: Stretch | null = null;
    let text = '';
    for (const words of texts) {
      const found = stretchOf(
        own,
        ruler.measureText(words).width,
        tall,
        screen
      );
      if (found && (!best || found.cost < best.cost - 300)) {
        best = found;
        text = words;
      }
      if (best && best.cost < 900) break;
    }
    if (!best) return;
    name.style.fill = best.inside ? T.bone : which ? T.you : T.line;
    ride.setAttribute('d', rideOf(own, best));
    said.textContent = text;
    heard.textContent = text;
    light(which, where, 'run');
    name.classList.add('on');
  }

  return {
    set(next: Field): void {
      field = next;
    },
    /** Which line this is on, or near enough to. */
    under(where: Point, within: number): number | null {
      let best: number | null = null;
      let least = within;
      field?.lines.forEach((own, i) => {
        const far = away(own, where);
        if (far < least) {
          least = far;
          best = i;
        }
      });
      return best;
    },
    say,
    later,
    hush,
    hold(which: number, where: Point): void {
      hush();
      light(which, where, 'hold');
    },
    /** Whether a finger has it, or a name is being said. */
    busy: (): '' | 'hold' | 'run' => how,
    /** The next line each time, so it can be done with a key, or without aiming. */
    next(screen: Point): void {
      if (!field?.lines.length) return;
      const { lines, sheet } = field;
      // The practices first, and you last.
      next += 1;
      const which = next % lines.length;
      const { P } = lines[which];
      const x =
        sheet.W *
        (which ? (sheet.phone ? 0.5 : 0.62) : sheet.phone ? 0.12 : 0.24);
      let best = 0;
      let least = Infinity;
      for (let q = 0; q < P.length; q += 2) {
        const far = Math.abs(P[q] - x);
        if (P[q + 1] < screen[1] - 30 && far < least) {
          least = far;
          best = q;
        }
      }
      hush();
      say(which, [P[best], P[best + 1]], screen);
      later(STAYS);
    },
    /** Draws the colour as far as it has run. True while it is still running. */
    frame(now: number): boolean {
      const own = field?.lines[id];
      if (!own || !lit || !glow || !field) return false;
      const { u, W, H } = field.sheet;
      const holding = how === 'hold';
      const t = still() ? 1 : clamp((now - since) / (holding ? 520 : 1100));
      const gone = Math.sin(Math.PI * t * 0.5);
      const more = led ? 0.75 : gone * 0.75;
      const wide = 110 * Math.max(0.7, u);
      const { P, half, seed } = own;
      glow.setAttribute(
        'r',
        String(
          holding ? mix(16, 110, gone) : 110 + ease(t) * Math.max(W, H) * 1.7
        )
      );
      lit.setAttribute(
        'd',
        ink(
          P,
          (_, __, i) => {
            const far = (P[i * 2] - at[0]) ** 2 + (P[i * 2 + 1] - at[1]) ** 2;
            const swell = Math.min(1, 6 / (half[i] + 1));
            return (
              half[i] * 2 * (1.03 + more * swell * Math.exp(-far / wide ** 2))
            );
          },
          seed
        )
      );
      said?.setAttribute(
        'startOffset',
        (3 + 22 * (1 - ease(Math.min(1, t * 1.4)))).toFixed(1)
      );
      return t < 1;
    },
  };
}
export type Naming = ReturnType<typeof makeNaming>;
