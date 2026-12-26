/**
 * Where each stage stands on the way through the dark, and what is said at the
 * turn. The server decides both, so a wrong answer is in the first paint.
 */
import { describe, expect, it } from 'vitest';
import { stageArc } from '$lib/components/ui/PortalWorld/world-model';
import { pageFiles, saidIn } from '../__fixtures__/sheets';
import { FRAG } from './shader';
import {
  APART,
  deepestOf,
  linesOf,
  midRoom,
  PER,
  ROOMS,
  type Rooms,
  rowOf,
  shownTo,
  tellStages,
  turnOf,
} from './words';

const stages = (n: number) =>
  Array.from({ length: n }, (_, i) => stageArc(i, n));
const kinds = (n: number) => tellStages(stages(n)).map((one) => one.kind);

describe('the way down and up', () => {
  it('starts in the day, has one lowest point, and ends where it gets light', () => {
    expect(kinds(1)).toEqual(['low']);
    expect(kinds(2)).toEqual(['low', 'dawn']);
    expect(kinds(3)).toEqual(['first', 'low', 'dawn']);
    expect(kinds(5)).toEqual(['first', 'mid', 'mid', 'low', 'dawn']);
    for (let n = 1; n <= 14; n++) {
      const all = kinds(n);
      expect(all.filter((kind) => kind === 'low')).toHaveLength(1);
      expect(all.indexOf('dawn')).toBe(n > 1 ? n - 1 : -1);
    }
  });

  it('keeps the day longer when there are many, and goes down evenly', () => {
    expect(kinds(12).filter((kind) => kind === 'first')).toHaveLength(3);
    const down = tellStages(stages(12))
      .filter((one) => one.kind === 'mid')
      .map((one) => one.t);
    expect(down[0]).toBe(0);
    expect(down.at(-1)).toBe(1);
    expect(down).toEqual([...down].sort((a, b) => a - b));
  });

  it('is never lowest where it gets light, whatever the creator chose', () => {
    expect(
      deepestOf([
        { depth: 0.2, dawn: 1 },
        { depth: 1, dawn: 1 },
      ])
    ).toBe(0);
  });

  it('steps to the right on the way down, and never off the page', () => {
    for (const n of [1, 2, 4, 12]) {
      const deepest = deepestOf(stages(n));
      const across = Array.from(
        { length: n },
        (_, i) => rowOf('Go down slowly.', i, deepest, n).x
      );
      expect(across).toEqual([...across].sort((a, b) => a - b));
      expect(Math.min(...across)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...across)).toBeLessThanOrEqual(1);
    }
  });
});

describe('what is said at the turn', () => {
  it.each<[string | null, (string | null)[]]>([
    [
      'You do not climb out. It gets light. Then you rest.',
      ['You do not climb out.', 'It gets light.', 'Then you rest.'],
    ],
    ['It gets light.', [null, 'It gets light.', null]],
    [null, [null, null, null]],
  ])('%s', (about, [dark, sky, rest]) => {
    expect(turnOf(about)).toEqual({ dark, sky, rest });
  });

  it('is nothing when the first sentence is long: every word stays below', () => {
    const about = `${'A long way of saying it, '.repeat(4)}and on. Short.`;
    expect(turnOf(about)).toEqual({ dark: null, sky: null, rest: about });
  });
});

const TRACK = -0.035;
const lines = (text: string, room: Rooms) => {
  const { wide, tall } = linesOf(text, TRACK, room);
  return [wide.ends.length, tall.ends.length];
};
it.each<[string, Rooms, [wide: number, tall: number]]>([
  ['The Decent Into Madness', ROOMS.open, [2, 4]],
  // One line more would be no larger: its longest word stands alone already.
  ['Return to the Shoreline', ROOMS.open, [2, 3]],
  ['Tending the Grief', ROOMS.open, [2, 2]],
  ['Home', ROOMS.open, [1, 1]],
  // In two lines this was two thirds as large as it was drawn.
  ['Cross over, and say what you bring.', ROOMS.first, [3, 3]],
  ['Go down slowly, with the breath.', midRoom(0.5), [2, 3]],
  ['Come back up, changed.', ROOMS.dawn, [2, 3]],
  [
    'I do not take you anywhere I have not been myself. I go first, and I stay where you can hear me.',
    ROOMS.guide,
    [4, 6],
  ],
])('takes one line more only where its letters grow a good deal: %s', (text, room, said) => {
  expect(lines(text, room)).toEqual(said);
});

it('knows the room each of them has as the stylesheet does', () => {
  const sheet = pageFiles.find((one) => one.name === 'light')?.sheet ?? '';
  const said = saidIn(sheet);
  const PHONE = '@media (max-width: 699px)';
  /** What the sheet says last of it, for one window. A share of the height is said in svh. */
  const last = (property: string, ends: string[], medias: string[]) => {
    const all = said.filter(
      (one) =>
        one.property === property &&
        medias.includes(one.media) &&
        ends.some(
          (end) =>
            one.selector.endsWith(` ${end}`) ||
            (one.selector.endsWith(') .big') &&
              one.selector.includes(end.split(' ')[0]) &&
              one.selector.includes(':is('))
        )
    );
    const value = all.at(-1)?.value ?? '';
    return value.endsWith('svh')
      ? Number.parseFloat(value) / 100
      : Number(value);
  };
  const AT: Partial<Record<keyof typeof ROOMS, string[]>> = {
    why: ['.why .big'],
    first: ['.first .big'],
    low: ['.lone .big'],
    dawn: ['.beat .big'],
    guide: ['.guide .big'],
    came: ['.came .big'],
    next: ['.came .big + .big'],
    got: ['.got .big'],
  };
  for (const [id, ends] of Object.entries(AT)) {
    const [wide, tall] = ROOMS[id as keyof typeof ROOMS];
    const read = (medias: string[]) => [
      last('--span', ends, medias),
      last('--high', ends, medias),
    ];
    expect([id, read([''])]).toEqual([id, wide]);
    expect([id, read(['', PHONE])]).toEqual([id, tall]);
  }
});

describe('what the sheet and the page both know', () => {
  const said = saidIn(
    pageFiles.find((one) => one.name === 'light')?.sheet ?? ''
  );
  const sheetSays = (end: string, property: string, media = '') =>
    said.find(
      (one) =>
        one.selector.endsWith(` ${end}`) &&
        one.property === property &&
        one.media === media
    )?.value ?? 'not said';

  it('has a photograph nearly gone where the words across the edge begin', () => {
    // A pale piece of a calendar lay behind the first practice of a real portal.
    const vw = (value: string) => Number(/^([\d.]+)vw/.exec(value)?.[1]);
    const [says, gap] = [
      sheetSays('.first', 'grid-template-columns'),
      sheetSays('.first', 'gap').replace(/^0 calc\(/, ''),
    ];
    const words = vw(says) + vw(gap);
    const wide = vw(sheetSays('.first .pic', 'width'));
    const end = vw(sheetSays('.first .pic', 'left')) + wide;
    const fades = Number(/ease\(\(1\. - q\.x\) \/ (\.\d+)/.exec(FRAG)?.[1]);
    const t = (end - words) / (fades * wide);
    expect(t * t * (3 - 2 * t)).toBeLessThan(0.4);
  });

  it('keeps room for what stands beside the price on a phone', () => {
    const em = (value: string) => Number(/^([\d.]+)em$/.exec(value)?.[1]);
    const per = em(
      sheetSays('.sum .per', 'font-size', '@media (max-width: 699px)')
    );
    expect(PER).toBe(per);
    expect(APART).toBeGreaterThanOrEqual(
      em(sheetSays('.sum', 'gap')) +
        per * em(sheetSays('.sum .per', 'margin-left'))
    );
  });
});

it('shows a line with its tails, and lets the next one come up softly', () => {
  // This type in lines of 1.02, read from a picture: a line's tails end at 1.14, and the next one stands on 1.88.
  const size = 43;
  const tall = 1.02 * size;
  const seen = (at: number, y: number) => {
    const [whole, gone] = [...shownTo(at, tall).matchAll(/(-?[\d.]+)px/g)].map(
      (one) => Number(one[1])
    );
    return Math.min(1, Math.max(0, (gone - y) / (gone - whole)));
  };
  expect(seen(tall, 0.9 * size)).toBe(1);
  expect(seen(tall, 1.14 * size)).toBeGreaterThan(0.8);
  expect(seen(tall, 1.88 * size)).toBe(0);
  // Before the first line, nothing at all.
  expect(seen(-tall, 0)).toBe(0);
});

it('sets a text in more lines on a phone, and loses no word', () => {
  const text = 'I do not take you anywhere I have not been myself.';
  const { words, wide, tall } = linesOf(text, TRACK, ROOMS.guide);
  expect(words.join(' ')).toBe(text);
  expect(tall.ends.length).toBeGreaterThan(wide.ends.length);
  for (const { ends } of [wide, tall]) expect(ends.at(-1)).toBe(words.length);
});
