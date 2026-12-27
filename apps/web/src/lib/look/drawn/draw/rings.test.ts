import { describe, expect, it } from 'vitest';
import {
  drawRings,
  firstOpen,
  type RingStage,
  ringStep,
  ringsOpening,
  roundDot,
} from './rings';

const stage = (name: string, ...done: boolean[]): RingStage => ({
  name,
  total: done.length,
  done: done.filter(Boolean).length,
  practices: done.map((d) => ({ done: d })),
});
const STAGES = [
  stage('Arriving', true, false),
  stage('Listening', false),
  stage('Staying', false),
];

describe('a portal’s rings', () => {
  it('has a ring for each stage and a dot for each practice', () => {
    const drawn = drawRings(STAGES, { width: 330, next: 2 });
    expect(drawn.rings).toHaveLength(3);
    expect(drawn.dots.map((dot) => dot.state)).toEqual([
      'done',
      'next',
      'later',
      'later',
    ]);
    expect(drawn.dots.map((dot) => dot.n)).toEqual([1, 2, 3, 4]);
    expect(drawn.names.map((name) => name.text)).toEqual([
      'Arriving',
      'Listening',
      'Staying',
    ]);
  });

  it('closes a ring only when its whole stage is done', () => {
    const shut = (stages: RingStage[]) =>
      drawRings(stages).rings.map((ring) => ring.shut);
    expect(shut(STAGES)).toEqual([false, false, false]);
    expect(shut([stage('One', true, true), stage('Two', false)])).toEqual([
      true,
      false,
    ]);
  });

  it('draws the same thing from the same stages, on the server and here', () => {
    expect(drawRings(STAGES, { width: 330 })).toEqual(
      drawRings(STAGES, { width: 330 })
    );
  });

  it('draws nothing that is not a number, whatever the stages', () => {
    const odd = [
      [],
      [stage('Empty')],
      [stage('One', true)],
      Array.from({ length: 12 }, (_, i) => stage(`${i}`, false, true, false)),
    ];
    for (const stages of odd) {
      for (const width of [44, 330, 560]) {
        expect(JSON.stringify(drawRings(stages, { width }))).not.toMatch(
          /NaN|Infinity|null,null/
        );
      }
    }
  });

  it('knows the first one not done, in any order', () => {
    expect(firstOpen(STAGES)).toBe(2);
    expect(firstOpen([stage('One', true, true)])).toBeNull();
    expect(firstOpen([stage('One', false, true)])).toBe(1);
  });
});

describe('the rings while something changes', () => {
  it('begin from the line as it stands, and end on the line as it will stand', () => {
    const now = [stage('Arriving', true, true), ...STAGES.slice(1)];
    const step = ringStep(STAGES, 0, 1, 330);
    expect(step.ink(0).d).toBe(drawRings(STAGES, { width: 330 }).rings[0]?.ink);
    expect(step.last).toBe(true);
    expect(step.ink(1).d).not.toBe(step.meet(1));
    expect(step.meet(1)).toBe(drawRings(now, { width: 330 }).rings[0]?.ink);
  });

  it('do not close a ring that has another practice still open', () => {
    const three = [stage('One', false, false, true)];
    expect(ringStep(three, 0, 0, 330).last).toBe(false);
    const inked = [stage('One', true, false, true)];
    expect(ringStep(three, 0, 0, 330).ink(1).d).toBe(
      drawRings(inked, { width: 330 }).rings[0]?.ink
    );
  });

  it('have less far to go from part way through', () => {
    const step = ringStep(STAGES, 1, 0, 330);
    expect(step.length(0.5)).toBeCloseTo(step.length(0) / 2);
  });

  it('open outwards, the inner ones most, and the outer one stays where it was', () => {
    const { rings, light, mark } = ringsOpening(3, 560);
    expect(rings[0]).toBeGreaterThan(rings[1] ?? 0);
    expect(rings[1]).toBeGreaterThan(rings[2] ?? 0);
    expect(rings[2]).toBeCloseTo(1, 1);
    expect(light).toBeGreaterThan(1);
    expect(mark).toBeGreaterThan(1);
  });

  it('can have a line round the dot that was pressed', () => {
    const [dot] = drawRings(STAGES, { width: 330 }).dots;
    expect(dot && roundDot(dot)).toMatch(/^M[\d.]+/);
  });
});
