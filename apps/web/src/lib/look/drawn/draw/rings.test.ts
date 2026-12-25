import { describe, expect, it } from 'vitest';
import { drawRings, firstOpen, type RingStage } from './rings';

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
