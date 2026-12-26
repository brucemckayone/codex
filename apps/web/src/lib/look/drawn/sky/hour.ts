/**
 * The hour, for the top of For you: what to say, and what the light is like.
 * No place is asked for: the sun is worked out for the latitude of London.
 * Pure, so it is tested without a clock.
 */
import { clamp, mix } from '../draw/pen';

export type PartOfDay = 'morning' | 'afternoon' | 'evening';

export function partOfDay(date: Date): PartOfDay {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  return hour >= 12 && hour < 18 ? 'afternoon' : 'evening';
}

export interface Light {
  /** 1 once the mark is the moon. */
  night: number;
  /** Where the sun is: across the sky and up it, 0 to 1. */
  across: number;
  up: number;
  gold: number;
  pink: number;
  dusk: number;
}

/** The sun has just come up: what the page before leaves here, after signing in. */
export const JUST_UP: Light = {
  night: 0,
  across: 0.16,
  up: 0.3,
  gold: 1,
  pink: 0.2,
  dusk: 0,
};

/** The light on its way from one hour to another, `t` along. */
export const between = (from: Light, to: Light, t: number): Light => ({
  night: mix(from.night, to.night, t),
  across: mix(from.across, to.across, t),
  up: mix(from.up, to.up, t),
  gold: mix(from.gold, to.gold, t),
  pink: mix(from.pink, to.pink, t),
  dusk: mix(from.dusk, to.dusk, t),
});

/** 51.5 degrees north, in radians. */
const LATITUDE = 0.899;
/** Hours of light after the sun has set, and before it rises. */
const DUSK = 1.25;
const DAWN = 0.7;

export function lightAt(date: Date): Light {
  const year = date.getFullYear();
  const day =
    (Date.UTC(year, date.getMonth(), date.getDate()) - Date.UTC(year, 0, 0)) /
    864e5;
  const tilt =
    ((-23.44 * Math.PI) / 180) * Math.cos((2 * Math.PI * (day + 10)) / 365);
  const long =
    (Math.acos(clamp(-Math.tan(LATITUDE) * Math.tan(tilt), -1, 1)) * 24) /
    Math.PI;
  // Clocks an hour on, in summer, put noon an hour later.
  const winter = Math.max(
    new Date(year, 0, 1).getTimezoneOffset(),
    new Date(year, 6, 1).getTimezoneOffset()
  );
  const noon = 12 + (date.getTimezoneOffset() < winter ? 1 : 0);
  const rise = noon - long / 2;
  const set = noon + long / 2;
  const hour = date.getHours() + date.getMinutes() / 60;

  if (hour > rise - DAWN && hour < set + DUSK) {
    const t = (hour - rise) / (set - rise);
    const up = Math.sin(Math.PI * clamp(t));
    const low = 1 - clamp((up - 0.06) / 0.6);
    const evening = t > 0.5 ? low : 0;
    const after = clamp((hour - set) / DUSK);
    const before = clamp((rise - hour) / DAWN);
    return {
      night: 0,
      across: clamp(t),
      up: up - after * 0.5 - before * 0.4,
      gold: mix(0.45, 1, low) * (1 - after * 0.55),
      pink: Math.max(evening * (1 - after * 0.35), (1 - evening) * low * 0.28),
      dusk: after * 0.6,
    };
  }
  const since = hour > noon ? hour - set - DUSK : hour + 24 - set - DUSK;
  const through = clamp(since / (24 - long - DUSK - DAWN));
  return {
    night: 1,
    across: mix(0.12, 0.92, through),
    up: 0.62 + 0.38 * Math.sin(Math.PI * through),
    gold: 0.25,
    pink: 0,
    dusk: 1,
  };
}

/** Where the sun stands, in pixels of the sky's own box. */
export function sunIn(
  box: {
    width: number;
    /** How far down the horizon is. */
    horizon: number;
    /** Where the greeting ends. */
    edge: number;
    /** The bar floats over the top of the sky (under 64rem). */
    small: boolean;
  },
  { across, up }: Pick<Light, 'across' | 'up'>
): { x: number; y: number; r: number } {
  const { width, horizon, edge, small } = box;
  const r = width < 700 ? 27 : Math.min(50, horizon * 0.27);
  const top = small ? 74 + r : r + 16;
  const from = small
    ? 0.3
    : Math.min(0.8, Math.max(0.56, (edge + r * 1.7) / width));
  return {
    x: width * mix(from, small ? 0.86 : 0.93, across),
    y: horizon - up * (horizon - top),
    r,
  };
}
