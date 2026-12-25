/**
 * What each stage does to the line, and how the words of this page are set.
 * PURE: the server knows all of it, so nothing moves when the page starts.
 */
import type { DocStage } from '$lib/portals/sales/document';
import { letterWidth } from '../letters';

/* ── What a stage does ── */
/**
 * - cross: the first. The line is drawn down to a knot, and the practices are tied to it.
 * - step: further in. The line goes over, or rests.
 * - down: the day ends beside it.
 * - deep: the lowest. It hangs alone and is laid along the ground.
 * - return: it gets light, and everything that was gathered falls into it.
 */
export type Role = 'cross' | 'step' | 'down' | 'deep' | 'return';
export type Side = 'L' | 'R';
/** A step crosses the page, or holds still while its practices stand in a row. */
export interface Step {
  form: 'sweep' | 'hold';
  /** The side the line was on, and the one it is on when the stage is done. */
  was: Side;
  side: Side;
}
export interface Told {
  role: Role;
  step: Step | null;
  /** How many minutes hang on each of its lines. */
  minutes: number[];
}

/** A stage with more than {@link MOST} practices shows this many, and opens the rest. */
export const FEW = 3;
export const MOST = 4;
/** A practice whose length nobody knows is as heavy as a short one. */
export const UNKNOWN_MINUTES = 8;

type Known = Pick<DocStage, 'depth' | 'dawn'> & {
  practices: readonly Pick<DocStage['practices'][number], 'min'>[];
};

const total = (list: readonly number[]): number =>
  list.reduce((a, b) => a + b, 0);
export const minutesOf = (stage: Known): number[] =>
  stage.practices.map((practice) => practice.min ?? UNKNOWN_MINUTES);

/** What each stage does. It comes from how deep the stage is, never from its number. */
export function tellStages(stages: readonly Known[]): Told[] {
  const n = stages.length;
  let low = -1;
  if (n > 1)
    stages.forEach((stage, i) => {
      if (!stage.dawn && (low < 0 || stage.depth >= stages[low].depth)) low = i;
    });
  const told = stages.map((stage, i): Told => {
    const all = minutesOf(stage);
    return {
      role: roleOf(i),
      step: null,
      minutes:
        all.length > MOST ? [...all.slice(0, FEW), total(all.slice(FEW))] : all,
    };
    function roleOf(at: number): Role {
      if (n > 1 && stage.dawn) return 'return';
      if (at === 0) return 'cross';
      if (at === low) return 'deep';
      return at === low - 1 ? 'down' : 'step';
    }
  });

  const forms = told
    .filter((stage) => stage.role === 'step')
    .map((_, j): Step['form'] => (j % 3 === 2 ? 'hold' : 'sweep'));
  // The line has to be back on the left when the day ends, so it crosses an even number of times.
  if (forms.filter((form) => form === 'sweep').length % 2) {
    const last = forms.lastIndexOf('hold');
    if (last < 0) forms[0] = 'hold';
    else forms[last] = 'sweep';
  }
  let side: Side = 'L';
  for (const stage of told) {
    if (stage.role !== 'step') continue;
    const form = forms.shift() ?? 'hold';
    const was = side;
    if (form === 'sweep') side = side === 'L' ? 'R' : 'L';
    stage.step = { form, was, side };
  }
  return told;
}

/* ── How large ── */
/** Longer than `easy` letters, a text is set smaller: 1, and never less than 0.42. */
export const smaller = (text: string, easy: number): number =>
  Math.max(0.42, Math.min(1, Math.sqrt(easy / Math.max(1, text.length))));
/** The widest word, in letters' own heights: no line can be narrower than it. */
export const widestWord = (text: string, track: number): number =>
  Math.max(
    1,
    ...text
      .trim()
      .split(/\s+/)
      .map((one) => letterWidth(one, track))
  );

/* ── The title ── */
type Words = readonly string[];
const wide = (line: Words, track: number) => letterWidth(line.join(' '), track);

/** Words in so many lines, the widest of them as narrow as it can be. The first is rather the shorter. */
function even(words: Words, n: number, track: number): string[][] {
  if (n <= 1 || words.length <= 1) return [[...words]];
  let best: string[][] = [[...words]];
  let least = Infinity;
  for (let i = 1; i <= words.length - 1; i++) {
    const lines = [
      words.slice(0, i),
      ...even(words.slice(i), n - 1, track),
    ] as string[][];
    const widths = lines.map((line) => wide(line, track));
    const most =
      Math.max(...widths) + (widths[0] > (widths.at(-1) ?? 0) ? 0.2 : 0);
    if (most < least) {
      least = most;
      best = lines;
    }
  }
  return best;
}

/** What the drawing has room for: the largest letters, how wide a line may be, and how tall one of the two places is. */
interface Room {
  full: number;
  line: number;
  tall: number;
  leading: number;
  /** A size that is large enough: no more lines are tried for a larger one. */
  enough: number;
  most: number;
}
const WIDE: Room = {
  full: 140,
  line: 925,
  tall: 176,
  leading: 1.02,
  enough: 0.8,
  most: 2,
};
const PHONE: Room = {
  full: 70,
  line: 352,
  tall: 131,
  leading: 0.93,
  enough: 0.96,
  most: 3,
};

export interface Title {
  /** A single word stands alone, larger. */
  one: boolean;
  /** Its two places; in each its lines on a wide screen; in each of those its lines on a phone. */
  places: string[][][];
  /** How large, in the drawing's own numbers. */
  wide: number;
  phone: number;
  /** Each place has more than one line on a wide screen. */
  many: boolean;
  /** On a phone it is as large as it can be, and has the room to be set in. */
  roomy: boolean;
}

/** The title stands in two places, with a line between them. A long one takes more lines in each. */
export function titleOf(title: string, track: number): Title {
  const words = title.trim().split(/\s+/);
  if (words.length === 1) {
    const em = letterWidth(words[0], track);
    return {
      one: true,
      places: [[[words[0]]]],
      wide: Math.min(170, WIDE.line / em),
      phone: Math.min(104, 282 / em),
      many: false,
      roomy: false,
    };
  }
  const halves = even(words, 2, track);
  const sizeOf = (room: Room, lines: readonly Words[], each: number) =>
    Math.min(
      room.full,
      room.line / Math.max(...lines.map((line) => wide(line, track))),
      room.tall / (each * room.leading)
    );
  /** How many lines in each place let it be largest. */
  const linesIn = (room: Room, least: number): number => {
    let best = { size: 0, lines: least };
    for (let lines = least; lines <= room.most; lines++) {
      const all = halves.flatMap((half) => even(half, lines, track));
      const size = sizeOf(room, all, lines);
      if (size > best.size * 1.04) best = { size, lines };
      if (lines === least && size >= room.full * room.enough) break;
    }
    return best.lines;
  };
  const onWide = linesIn(WIDE, 1);
  // A line on a wide screen is one or more of a phone's: the same words, in the page once.
  const onPhone = linesIn(PHONE, onWide);
  const places = halves.map((half) => {
    const lines = even(half, onPhone, track).map((line) => line.join(' '));
    if (onWide < 2 || lines.length < 2) return [lines];
    if (lines.length === 2) return lines.map((line) => [line]);
    const [a, b, c] = lines;
    return wide([a, b], track) < wide([b, c], track)
      ? [[a, b], [c]]
      : [[a], [b, c]];
  });
  const phone = sizeOf(
    PHONE,
    places.flat(2).map((line) => [line]),
    onPhone
  );
  return {
    one: false,
    places,
    // Of the lines as they are set: two of a phone's can be wider than the best cut.
    wide: sizeOf(WIDE, places.flat(), onWide),
    phone,
    many: onWide > 1,
    roomy: phone === PHONE.full,
  };
}

/* ── The overview, the price and the button ── */
/** How the names in the overview are set: fewer stages, larger names. */
export function bandsOf(
  stages: readonly Pick<DocStage, 'name'>[]
): '' | 'some' | 'long' | 'many' | 'most' {
  const longest = Math.max(0, ...stages.map((stage) => stage.name.length));
  if (stages.length > 8) return 'most';
  if (stages.length > 5) return 'many';
  if (longest > 28) return 'long';
  return longest > 16 ? 'some' : '';
}
/** What is smaller beside the price ("a month"), as a share of its size. */
export const PER = 0.44;
export const priceWidth = (price: string, per: string, track: number): number =>
  letterWidth(price, track) + PER * letterWidth(` ${per}`, track);

/** Every practice's line, lying in the button: seen when somebody points at it. */
export function strandsOf(minutes: readonly number[]): string {
  if (minutes.length > 24 || minutes.length < 2)
    return 'linear-gradient(rgb(0 0 0 / .18), rgb(0 0 0 / .18))';
  const all = total(minutes);
  let at = 0;
  const cuts = minutes.slice(0, -1).flatMap((min) => {
    at += min;
    const y = `${((at / all) * 100).toFixed(2)}%`;
    return [
      `transparent calc(${y} - .5px)`,
      `rgb(0 0 0 / .3) calc(${y} - .5px)`,
      `rgb(0 0 0 / .3) calc(${y} + .5px)`,
      `transparent calc(${y} + .5px)`,
    ];
  });
  return `linear-gradient(${cuts.join(', ')})`;
}
