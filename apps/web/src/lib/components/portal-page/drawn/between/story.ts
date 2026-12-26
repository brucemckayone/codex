/**
 * What the portal's own stages do to the slabs. Every number the picture is
 * made of comes from here. PURE.
 *
 * Near is what has closed. Far is what is still warm behind it. The light is
 * how much of that reaches you. The page is one day long, and after the lowest
 * point it is morning.
 */
import type { DocStage } from '$lib/portals/sales/document';
import { type Gap, type Hold, mix } from './slabs';

type Depth = Pick<DocStage, 'dawn'>;

/** How far in each stage is, 0 to 1, whatever the number of stages. Null for the last one, where it turns. */
export function deepOf(stages: readonly Depth[]): (number | null)[] {
  const n = stages.length;
  return stages.map(({ dawn }, i) => {
    if (dawn || n === 1) return null;
    return n > 2 ? i / (n - 2) : 1;
  });
}
/** The first stage in the dark. Half of the way down is, and never more than four, however long the way is: the dark is somewhere the page goes, once. */
export function duskOf(stages: readonly Depth[]): number {
  const down = deepOf(stages).filter((t) => t !== null).length;
  return down - Math.min(4, Math.ceil(down / 2));
}
/** The lowest: the last one before it turns. -1 when it only turns. */
export const lowestOf = (stages: readonly Depth[]): number =>
  deepOf(stages).findIndex((t) => t !== null && t > 0.999);

/** How the words of a stage are set out on its slab. */
export type Set = 'row' | 'steps' | 'lines' | 'brief' | 'stack';
export interface Place {
  /** a and b are the opening's two; then the way, the stages, the guide, and what is past the last gap. */
  id: string;
  /** How much light is left on the stone where the gap's own does not reach. */
  tone: number;
  gap?: Gap;
  /** The stone is dark: its words are pale. */
  dark?: boolean;
  low?: boolean;
  turn?: boolean;
  set?: Set;
  /** A photograph on it, and how strong. */
  picture?: string | null;
  strong?: number;
  /** How far in it is. */
  t?: number;
}
export interface Told {
  stages: readonly (Depth & Pick<DocStage, 'image'>)[];
  /** Stages that are told in short. */
  brief: readonly boolean[];
  guide: { image: string | null } | null;
}

export function tell(
  { stages, brief, guide }: Told,
  { W, H, phone }: { W: number; H: number; phone: boolean }
): Place[] {
  const R = phone ? 0.95 * W : H;
  const gap = (
    lean: number,
    front: number,
    touch: number,
    reach: number,
    more: Partial<Gap> = {}
  ): Gap => ({
    lean,
    front: front * H,
    back: front * H * 0.42,
    touch: touch * H,
    reach: reach * R,
    turn: 0.26,
    step: 0.055 * H,
    cut: 0.42 * H,
    power: 1,
    H,
    hue: 0,
    seed: 0,
    ...more,
  });
  const out: Place[] = [
    { id: 'a', tone: 0.97 },
    {
      id: 'b',
      tone: 0.82,
      gap: phone
        ? gap(-0.24, 0.115, 2.2, 0.3)
        : gap(0.12, 0.17, 2.4, 0.27, { turn: 0.22 }),
    },
    {
      id: 'way',
      tone: phone ? 0.89 : 0.8,
      gap: gap(phone ? 0.05 : 0.13, phone ? 0.115 : 0.14, 2.2, 0.3),
    },
  ];
  const lowest = phone ? 0.6 : 0.655;
  const first = duskOf(stages);
  const deep = deepOf(stages);
  const downs = deep.filter((t) => t !== null).length;
  deep.forEach((t, i) => {
    const picture = stages[i].image;
    const id = `s${i}`;
    if (t === null) {
      out.push({
        id,
        tone: 0.11,
        turn: true,
        strong: 0.28,
        picture,
        set: 'stack',
        gap: gap(0.07, phone ? 0.16 : 0.18, 5, 3, { power: 1.08 }),
      });
      return;
    }
    // Stone in between pale and dark would leave no ink that can be read on it, so it is one or the other.
    const pale = i < first;
    // The lowest gap is measured from where the slabs meet, just over the stone.
    const low = t > 0.999;
    let set: Set = pale ? 'row' : 'steps';
    if (brief[i]) set = 'brief';
    else if (low) set = 'lines';
    let strong = pale ? 0.64 : 0.8;
    if (low) strong = 0.5;
    let reach = mix(0.46, 0.17, t ** 0.75);
    if (low) reach = phone ? 0.16 : 0.11;
    else if (phone && pale) reach = 0.6;
    else if (phone) reach = brief[i] ? 0.075 : 0.21;
    out.push({
      id,
      t,
      low,
      picture,
      strong,
      set,
      tone: pale
        ? mix(0.81, 0.75, i / Math.max(1, first))
        : mix(0.105, 0.034, (i - first) / Math.max(1, downs - 1 - first)),
      dark: !pale,
      gap: gap(
        mix(0.13, 0.25, t),
        low ? 0.03 : mix(0.12, 0.045, t ** 0.8),
        low ? 0.5 - lowest + 0.04 : mix(2, 1.05, t),
        reach,
        {
          power: low ? 0.92 : mix(1, 0.94, t),
          hue: low ? 0.45 : mix(0.06, 0.32, t),
          ...(low ? { span: 0.1 * H } : {}),
        }
      ),
    });
  });
  if (guide)
    out.push({
      id: 'guide',
      strong: 1.22,
      tone: 0.95,
      picture: guide.image,
      gap: gap(0.03, phone ? 0.22 : 0.33, 9, 4, { turn: 0.2, hue: 0.07 }),
    });
  // The last gap: wider than the screen, the slabs square, the light everywhere.
  out.push({
    id: 'last',
    tone: 0.92,
    gap: gap(0, 0, 1e4, 9, {
      front: 2 * W,
      back: 2 * W,
      turn: 0,
      step: 0,
      cut: 0.15 * H,
    }),
  });

  /*
    The stone. It stands for whoever is reading: something broken off, caught
    in the gap. The way down wears it. At the lowest point it is what holds the
    slabs apart, so it is why there is any light. Then it comes up again, and
    at the end it lies free: the same stone, and what was always in it shows.
  */
  const put = (
    id: string,
    y: number | readonly number[],
    w: number,
    r: number,
    yaw: number,
    shade = 0.75
  ) => {
    const place = out.find((one) => one.id === id);
    if (place?.gap)
      place.gap.hold = {
        y: typeof y === 'number' ? [y] : y,
        w,
        r: r * H * (phone ? 0.86 : 1),
        yaw,
        shade,
      };
  };
  put('b', phone ? 0.115 : 0.2, 1, 0.064, 0.2);
  put('way', phone ? 0.44 : 0.52, 0.94, 0.062, 0.5, 0);
  deep.forEach((t, i) => {
    const id = `s${i}`;
    if (t === null) put(id, [0.72, phone ? 0.2 : 0.27], 0.4, 0.062, 1.5, 0.3);
    else if (t > 0.999) put(id, lowest, 0.46, 0.054, 1.2);
    else
      put(
        id,
        t < 0.2 ? 0.4 : [0.2, mix(0.45, 0.72, t)],
        mix(0.86, 0.56, t),
        mix(0.06, 0.054, t),
        0.5 + t
      );
  });
  put('guide', phone ? 0.6 : 0.66, 0.42, 0.068, 2, 0);
  // Lying on its side: worn, and still a stone.
  const free: Hold = {
    y: [phone ? 0.955 : 0.965],
    w: 0.56,
    r: (phone ? 0.115 : 0.145) * H,
    yaw: 1.2,
    roll: 1.35,
    shade: 0.75,
    free: true,
  };
  const end = out[out.length - 1];
  if (end.gap) end.gap.hold = free;
  out.forEach((place, i) => {
    if (!place.gap) return;
    place.gap.seed = i * 1.7 + 0.6;
    if (place.low && place.gap.hold) place.gap.hold.low = true;
  });
  return out;
}
