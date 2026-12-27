/** Where Explore's water goes: round the words, beside each topic, down through the rows, and into the lake. */
import { describe, expect, it } from 'vitest';
import type { Box } from '../land/boxes';
import { layOut, type Measured, type Passed, shares } from './lay';
import { banks, edges as edgesIn, flow, STEP } from './streams';

const SOURCE = {
  eye: [0.5, 0.5] as [number, number],
  from: [0.2, -0.3] as [number, number],
  going: [0.6, -0.8] as [number, number],
};
const edges = (l: number, t: number, w: number, h: number) => ({
  l,
  t,
  r: l + w,
  b: t + h,
});
const row = (t: number, x: number | null, over: Partial<Passed> = {}) => ({
  t,
  b: t + 300,
  x,
  ...over,
});

function page(over: Partial<Measured> = {}): Measured {
  const topics = [0, 1, 2, 3, 4, 5].map((i) =>
    edges(101 + i * 224, 540, 160, 160)
  );
  return {
    vw: 1440,
    vh: 900,
    H: 9000,
    phone: false,
    narrow: false,
    mark: edges(672, 18, 96, 96),
    halves: [edges(48, 120, 600, 120), edges(800, 120, 420, 120)],
    say: 310,
    topics,
    find: { t: 800, b: 860 },
    passed: [
      row(880, null, { head: edges(101, 880, 140, 40), b: 920 }),
      row(940, null, { under: true }),
      row(2400, null, { head: edges(48, 2400, 200, 60), b: 2460 }),
      row(2500, 1010),
      row(2900, 700),
    ],
    night: { t: 1800, b: 4000, words: 2400 },
    dark: false,
    last: 7000,
    boxes: [
      ...topics.map(({ l, t, r, b }): Box => [l, t, r - l, b - t]),
      [48, 2500, 900, 300],
      [1070, 2500, 320, 300],
    ],
    ...over,
  };
}

/** Where each stream is at a height: its left edge and its right. */
function flowing(measured: Measured, share?: number[]) {
  const water = flow(layOut(measured, SOURCE).plan);
  const out = edgesIn(water, share ?? Array(water.N).fill(1 / water.N), 26);
  return (y: number) => {
    const i = Math.round((y - water.y0) / STEP);
    const row = Math.floor(i / water.per) * water.cols;
    const o = (row + (i % water.per) * water.N) * 4;
    return Array.from({ length: water.N }, (_, j) => ({
      l: out[o + j * 4],
      r: out[o + j * 4 + 1],
    }));
  };
}
const at = (measured: Measured, y: number) => flowing(measured)(y);

describe('on a wide window', () => {
  it('comes down between the words of the title as one', () => {
    const all = at(page(), 190);
    expect(all[0].l).toBeGreaterThan(648);
    expect(all[5].r).toBeLessThan(800);
  });

  it('has a stream at the left of each topic, and on no word', () => {
    const measured = page();
    for (const y of [560, 640, 700, 1000, 1200])
      at(measured, y).forEach(({ l, r }, i) => {
        expect(r).toBeLessThan(measured.topics[i].l);
        expect(l).toBeGreaterThan(measured.topics[i].l - 80);
      });
  });

  it('goes through the place a row leaves it, one again', () => {
    const all = at(page(), 2650);
    expect(all[0].l).toBeGreaterThan(948);
    expect(all[5].r).toBeLessThan(1070);
  });

  it('never has one stream over another, whichever it is turned to', () => {
    for (const turned of [-1, 0, 3, 5]) {
      const share = shares(6, false, turned);
      expect(share.reduce((sum, s) => sum + s)).toBeCloseTo(1);
      const all = flowing(page(), share);
      let over = 0;
      for (let y = 140; y < 7000; y += 12)
        all(y).forEach(({ l }, j, row) => {
          if (j) over = Math.max(over, row[j - 1].r - l);
        });
      // An edge is never nearer its other than this.
      expect(over).toBeLessThan(0.41);
    }
  });

  it('is dark round the night alone, and all the way down in the dark theme', () => {
    const [from, to] = layOut(page(), SOURCE).night;
    expect(from).toBeLessThan(1800);
    // Dark before its first words.
    expect(to).toBeLessThan(2400);
    const { night } = layOut(page({ dark: true }), SOURCE);
    expect(night[1]).toBeLessThan(0);
    expect(night[2]).toBeGreaterThan(9000);
    expect(layOut(page({ night: null }), SOURCE).night[0]).toBeGreaterThan(9e5);
  });
});

describe('on a phone', () => {
  const phone = page({
    vw: 390,
    vh: 844,
    phone: true,
    narrow: true,
    mark: edges(20, 18, 36, 36),
    halves: [edges(84, 100, 200, 50), edges(84, 150, 170, 50)],
    topics: [0, 1, 2].map((i) => edges(84, 380 + i * 100, 200, 60)),
    find: { t: 700, b: 790 },
    passed: [row(900, 195), row(1300, 195)],
    night: null,
    last: 3000,
    H: 3800,
    boxes: [],
  });

  it('keeps to the left, and one leaves above each topic', () => {
    const [stays, last, , first] = at(phone, 400);
    expect(stays.r).toBeLessThan(84);
    // The first topic's has gone, and the last one's has not left yet.
    expect(first.l).toBeGreaterThan(390);
    expect(last.r).toBeLessThan(84);
  });

  it('gives most of it to the topic that is chosen', () => {
    const share = shares(3, true, 0);
    expect(share.reduce((sum, s) => sum + s)).toBeCloseTo(1);
    // They lie from the last topic to the first.
    expect(share.indexOf(Math.max(...share))).toBe(3);
  });
});

it('on a tablet, comes down past the line under the title before it goes to the left', () => {
  const tablet = page({
    vw: 768,
    narrow: true,
    mark: edges(346, 70, 76, 76),
    halves: [edges(26, 165, 320, 60), edges(436, 165, 230, 60)],
    say: 295,
    topics: [0, 1, 2].map((i) => edges(122, 560 + i * 108, 200, 60)),
    boxes: [[26, 248, 340, 47]],
  });
  // Beside the last of its words, and not over them.
  for (const { l } of at(tablet, 285)) expect(l).toBeGreaterThan(366);
  expect(at(tablet, 550)[0].r).toBeLessThan(122);
});

describe('with less on the page', () => {
  it.each([
    ['no topics', { topics: [] }],
    ['one topic', { topics: [edges(101, 540, 160, 160)] }],
    ['nothing in the list', { passed: [], last: 1500, H: 2200, night: null }],
    ['a title in one piece', { halves: [edges(48, 120, 600, 120)] }],
    ['the end close by', { passed: [], last: 1100, H: 1500, night: null }],
  ] as [
    string,
    Partial<Measured>,
  ][])('still runs down in order: %s', (_, over) => {
    for (const narrow of [false, true]) {
      const { plan } = layOut(page({ ...over, narrow }), SOURCE);
      for (const way of [plan.body, plan.widths])
        for (let i = 1; i < way.length; i++)
          expect(way[i][0]).toBeGreaterThan(way[i - 1][0]);
      const water = flow(plan);
      const out = edgesIn(water, Array(water.N).fill(1 / water.N), 26);
      expect(out.every(Number.isFinite)).toBe(true);
    }
  });
});

it('knows how far the page is from the water', () => {
  const water = flow(layOut(page(), SOURCE).plan);
  const run = edgesIn(water, shares(6, false, -1), 26);
  const { out, w } = banks({ ...water, out: run, W: 1440, H: 9000, cell: 9 });
  const far = (x: number, y: number) =>
    out[(Math.floor(y / 9) * w + Math.floor(x / 9)) * 2];
  expect(far(1010, 2650)).toBeLessThan(9);
  expect(far(100, 2650)).toBeGreaterThan(500);
});
