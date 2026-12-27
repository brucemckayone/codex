import { describe, expect, it } from 'vitest';
import { layOut } from './layout';
import {
  breathAt,
  chestAt,
  type Going,
  goOn,
  type Moment,
  NOWHERE,
  OPENING,
  openingAt,
} from './scroll';

const l = layOut({
  vw: 1440,
  vh: 900,
  H: 24000,
  phone: false,
  name: { x: 72, y: 98, w: 1296, h: 200 },
  corner: 600,
  burn: 3000,
  inn: 7000,
  lake: { l: 300, t: 9000, r: 1140, b: 9400 },
  shot: null,
  figure: { x: 800, y: 20000, w: 500, h: 677 },
  begin: { x: 400, y: 21000, w: 600, h: 400 },
  river: null,
});
const moment = (more: Partial<Moment>): Moment => ({
  sy: 0,
  dt: 1 / 60,
  t: 99,
  quick: true,
  still: false,
  ...more,
});
/** Stays at one place for some seconds. */
function stay(sy: number, seconds: number, from: Going = NOWHERE): Going {
  let going = from;
  for (let i = 0; i < seconds * 60; i++) going = goOn(going, moment({ sy }), l);
  return going;
}

describe('the roots', () => {
  it('wait for the mark to be written, the first time', () => {
    const early = goOn(NOWHERE, moment({ t: 1, quick: false }), l);
    expect(early.see).toBeLessThanOrEqual(0);
    expect(stay(0, 5).see).toBeGreaterThan(900);
  });

  it('come up over the lower half of the screen, and are never taken back', () => {
    const down = stay(4000, 5);
    expect(down.see).toBeCloseTo(4000 + 900 * 1.04, 0);
    const back = goOn(down, moment({ sy: 0 }), l);
    expect(back.see).toBe(down.see);
  });

  it('are nearly there at once after a long jump', () => {
    const jumped = goOn(stay(0, 5), moment({ sy: 5000 }), l);
    expect(jumped.see).toBeGreaterThan(5000 + 900 * 0.75);
  });
});

describe('the sun', () => {
  const high = l.water[0] - 900 * 0.86;

  it('is not drawn before it is near, takes its time, and stays drawn', () => {
    expect(stay(l.water[0] - 900 * 2, 3).draw).toBe(0);
    const coming = stay(high, 1);
    expect(coming.draw).toBeGreaterThan(0.3);
    expect(coming.draw).toBeLessThan(0.5);
    const whole = stay(high, 4);
    expect(whole).toMatchObject({ draw: 1, lit: 1 });
    expect(stay(0, 2, whole).draw).toBe(1);
  });

  it('goes down as the water comes up, and up again on the way back', () => {
    const set = stay(l.water[0] - 200, 8);
    expect(set.sink).toBeCloseTo(l.sun.R * 1.75, 0);
    expect(set.eve).toBeCloseTo(1, 1);
    const back = stay(high, 6, set);
    expect(back.sink).toBeLessThan(1);
    expect(back.eve).toBeLessThan(0.2);
  });
});

describe('the end', () => {
  it('waits for the water to have come into the person', () => {
    const before = stay(l.fig.y - 900, 3);
    expect(before.fed).toBe(0);
    expect(before.down).toBe(0);
    const after = stay(l.H - 900, 6);
    expect(after.fed).toBeCloseTo(1.4, 1);
    // The last roots reach every way out at the foot of the page.
    expect(after.down).toBeGreaterThan(l.H);
    expect(goOn(after, moment({ sy: 0 }), l)).toMatchObject({
      fed: after.fed,
      down: after.down,
    });
  });
});

describe('with less movement asked for', () => {
  it('everything is as it ends, wherever they are', () => {
    const top = goOn(NOWHERE, moment({ still: true }), l);
    expect(top).toMatchObject({ draw: 1, lit: 1, fed: 2 });
    expect(goOn(NOWHERE, moment({ still: true, sy: 9000 }), l)).toEqual(top);
    expect(breathAt(5, false)).toEqual({ pulse: -9, wave: -9, run: -9 });
    expect(chestAt(3, true)).toEqual(chestAt(8, true));
  });
});

describe('the opening', () => {
  it('writes the mark from nothing to the whole of it, never back', () => {
    let was = -1;
    for (let t = 0; t <= OPENING + 1; t += 0.05) {
      const { front } = openingAt(t, false);
      expect(front).toBeGreaterThanOrEqual(was);
      was = front;
    }
    expect(openingAt(0, false)).toEqual({ front: 0, ring: 0 });
    expect(openingAt(99, true)).toEqual({ front: 1.8, ring: 99 });
  });
});

describe('the breath', () => {
  it('goes out and comes round again, and nothing in it jumps while it is seen', () => {
    expect(breathAt(0, true).pulse).toBeCloseTo(-0.2);
    expect(breathAt(11, true)).toMatchObject({
      pulse: breathAt(0, true).pulse,
    });
    expect(chestAt(4.2, false).beat).toBeCloseTo(0);
    expect(chestAt(13, false).breath).toBeCloseTo(chestAt(3, false).breath);
  });
});
