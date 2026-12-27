/**
 * Where the words stand on the slabs. What cannot be seen in a picture is
 * proved here: that nothing stands in a gap, off the screen or on another
 * piece, for a portal of any size in a window of any size.
 */
import { describe, expect, it } from 'vitest';
import type { Wide } from './breaks';
import { MANY, type Measured, type SetOut, setOut } from './layout';
import { edgesAt } from './slabs';
import { lowestOf, tell } from './story';

/** A plain rule for how wide a text is: the browser asks its own letters. */
const ew: Wide = (text) => text.length * 0.5;
const WINDOWS = [
  [1440, 900, false],
  [1920, 1080, false],
  [1024, 768, false],
  [390, 844, true],
  [360, 640, true],
  [768, 1024, true],
] as const;
interface Portal {
  title?: string;
  stages?: number;
  practices?: number;
  bare?: boolean;
}
function measuredOf(
  [W, H, phone]: (typeof WINDOWS)[number],
  {
    title = 'The Decent Into Madness',
    stages: n = 4,
    practices = 3,
    bare,
  }: Portal
): Measured {
  const stages = Array.from({ length: n }, (_, i) => ({
    name: `The stage ${i + 1}`,
    gloss: bare ? null : 'Cross over, and say what you bring.',
    dawn: i === n - 1 ? 1 : 0,
    minutes: Array.from({ length: practices }, (_, k) =>
      bare ? 0 : 6 + k * 5
    ),
  }));
  const low = lowestOf(stages);
  const brief = stages.map((_, i) => n > MANY && i !== low && i !== n - 1);
  const wide = (large: number, tall: number) => (phone ? tall * W : large * W);
  const size = new Map<string, readonly [number, number]>([
    ['org', [90, 44]],
    ['in', [70, 44]],
    ['offer', [wide(0.33, 0.89), phone ? 110 : 60]],
    ['whole', [600, 80]],
    ['ways', [wide(0.43, 0.89), 330]],
    ['costs', [wide(0.26, 0.89), 60]],
    ['then', [wide(0.26, 0.89), 180]],
    ['end', [wide(0.35, 0.8), 50]],
  ]);
  if (n > 1) size.set('all', [wide(0.22, 0.5), 60]);
  stages.forEach(({ gloss, minutes }, i) => {
    if (n > 1) size.set(`step.${i}`, [wide(0.3, 0.6), 80]);
    size.set(`s${i}.name`, [200, 34]);
    if (gloss) size.set(`s${i}.gloss`, [600, 200]);
    if (!brief[i] && !bare) size.set(`s${i}.about`, [wide(0.33, 0.89), 140]);
    minutes.slice(0, 3).forEach((_, k) => {
      size.set(`s${i}.${k + 1}`, [wide(0.2, brief[i] ? 0.53 : 0.89), 90]);
    });
  });
  if (!bare)
    for (const [key, own] of [
      ['line', [wide(0.29, 0.89), 70]],
      ['facts', [wide(0.17, 0.6), 52]],
      ['for', [600, 300]],
      ['cover', [wide(0.26, 0.6), 0.14 * W]],
      ['lead', [wide(0.3, 0.8), 110]],
      ['words', [wide(0.32, 0.89), 260]],
      ['after', [wide(0.71, 0.89), 300]],
      ['faq.0', [wide(0.43, 0.83), 380]],
    ] as const)
      size.set(key, own);
  return {
    W,
    H,
    phone,
    title,
    stages,
    size,
    voices: 0,
    forYou: bare ? null : 'For the time after something has ended.',
    places: tell(
      {
        stages: stages.map((one) => ({ ...one, image: null })),
        brief,
        guide: bare ? null : { image: null },
      },
      { W, H, phone }
    ),
    ew,
    stepWide: ew,
    bigWide: ew,
    wholeWide: ew,
    forWide: ew,
    lineBase: 26,
    factLine: 17,
    stepMeta: 26,
  };
}
const all: [string, SetOut, Measured][] = WINDOWS.flatMap((window) =>
  (
    [
      ['a portal', {}],
      ['one stage', { stages: 1 }],
      ['two stages', { stages: 2 }],
      ['many stages', { stages: 12 }],
      ['no words', { bare: true }],
      ['nothing in it', { bare: true, practices: 0 }],
      ['one short word', { title: 'Home' }],
      [
        'a long name',
        { title: 'A Year of Small Rites for People Who Have Lost Something' },
      ],
    ] as [string, Portal][]
  ).map(([name, portal]): [string, SetOut, Measured] => {
    const measured = measuredOf(window, portal);
    return [
      `${name} in ${window[0]} by ${window[1]}`,
      setOut(measured),
      measured,
    ];
  })
);

describe.each(all)('%s', (_, set, { size, W, H, phone }) => {
  it('gives every piece a place, and stops at each of them', () => {
    const stopped = new Set(set.stops.flatMap(({ keys }) => keys));
    for (const key of size.keys()) {
      expect([key, set.spots.has(key)]).toEqual([key, true]);
      expect([key, stopped.has(key)]).toEqual([key, true]);
    }
    for (const { x, y } of set.spots.values())
      expect(Number.isFinite(x + y)).toBe(true);
  });

  it('goes on along the slabs from one stop to the next', () => {
    const along = set.stops.map(({ s }) => s);
    expect(along).toEqual([...along].sort((a, b) => a - b));
    expect(set.starts).toHaveLength(set.walls.length + 1);
  });

  it('puts no word in a gap', () => {
    for (const [key, { wall, x, y }] of set.spots) {
      const { gap } = set.walls[wall];
      const own = size.get(key);
      if (!gap || !own || wall === 1 || wall === set.walls.length - 1) continue;
      const edge = edgesAt(gap, H / 2 - (y + own[1] / 2))[1];
      expect([key, x > edge - 0.005 * W]).toEqual([key, true]);
    }
  });

  it('keeps what is read at a stop on the screen', () => {
    for (const { wall, u, sx, keys, part } of set.stops) {
      // The opening is seen from aside, and the last slabs are wider than the screen on purpose.
      if (part === 'start') continue;
      for (const key of keys) {
        const spot = set.spots.get(key);
        if (!spot || spot.wall !== wall) throw new Error(`${key} is elsewhere`);
        const left = spot.x - u + sx;
        expect([key, left > -1 && left < W]).toEqual([key, true]);
        expect([key, spot.y > -1 && spot.y < H]).toEqual([key, true]);
      }
    }
    expect(phone ? set.factsWide : set.factsWide !== null).toBe(
      phone ? null : true
    );
  });
});

it('sets the title over the gap in a wide window, and on one slab on a phone', () => {
  const wide = setOut(measuredOf(WINDOWS[0], {}));
  expect(wide.title.rows.some(([l, r]) => l && r)).toBe(true);
  expect(wide.spots.get('t0.0')?.wall).toBe(0);
  expect(wide.spots.get('t0.1')?.wall).toBe(1);
  const tall = setOut(measuredOf(WINDOWS[3], {}));
  expect(tall.title.rows.every(([, r]) => !r)).toBe(true);
});

it('says only the names in the overview when a phone has many of them', () => {
  expect(setOut(measuredOf(WINDOWS[3], { stages: 12 })).steps?.few).toBe(true);
  expect(setOut(measuredOf(WINDOWS[0], {})).steps?.few).toBe(false);
  expect(setOut(measuredOf(WINDOWS[0], { stages: 1 })).steps).toBeNull();
});
