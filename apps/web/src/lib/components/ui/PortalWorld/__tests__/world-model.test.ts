/**
 * Which world a portal lives in and how its stages move it (Codex-4mxee.10.1;
 * prototype H `kit/portalworld.js` worldOf, stageArc).
 */
import { describe, expect, test } from 'vitest';
import {
  cardArc,
  DEFAULT_WORLD,
  pathArc,
  resolveWorld,
  stageArc,
} from '../world-model';

describe('resolveWorld', () => {
  test('a portal nobody has chosen for is Mist', () => {
    expect(DEFAULT_WORLD).toBe('mist');
    expect(resolveWorld(null)).toBe('mist');
    expect(resolveWorld(undefined)).toBe('mist');
    expect(resolveWorld('')).toBe('mist');
  });

  test('a chosen world is kept; an unknown one is Mist', () => {
    expect(resolveWorld('depths')).toBe('depths');
    expect(resolveWorld('water')).toBe('water');
    expect(resolveWorld('night')).toBe('night');
    expect(resolveWorld('aurora')).toBe('mist');
  });
});

describe('stageArc: deeper with each stage, darkest just before the end, a dawn at the last', () => {
  test("four stages give the owner's arc with no settings", () => {
    const arc = [0, 1, 2, 3].map((i) => stageArc(i, 4));
    expect(arc.map((a) => Math.round(a.depth * 100) / 100)).toEqual([
      0.3, 0.65, 1, 0.3,
    ]);
    expect(arc.map((a) => a.dawn)).toEqual([0, 0, 0, 1]);
    // Night's moon: new to full at the middle of the path.
    expect(arc.map((a) => a.phase)).toEqual([0.125, 0.375, 0.625, 0.875]);
  });

  test('two stages: deeper, then the dawn; one stage: deeper, at the middle', () => {
    expect(stageArc(0, 2)).toEqual({ depth: 0.6, dawn: 0, phase: 0.25 });
    expect(stageArc(1, 2)).toEqual({ depth: 0.3, dawn: 1, phase: 0.75 });
    expect(stageArc(0, 1)).toEqual({ depth: 0.6, dawn: 0, phase: 0.5 });
  });

  test("a stage's own mood wins over its place", () => {
    expect(stageArc(0, 4, 'darkest')).toMatchObject({ depth: 1, dawn: 0 });
    expect(stageArc(1, 4, 'dawn')).toMatchObject({ depth: 0.3, dawn: 1 });
    expect(stageArc(1, 4, 'not-a-mood').depth).toBeCloseTo(0.65);
  });
});

describe('where a world stands on a surface', () => {
  test('a card stands at its first stage', () => {
    expect(cardArc(4)).toEqual({ travel: 0, ...stageArc(0, 4) });
    expect(cardArc(0)).toEqual({ travel: 0, ...stageArc(0, 1) });
  });

  test('Your portal stands at the stage you are on, or the last once walked', () => {
    const stages = [{ state: 'done' }, { state: 'now' }, { state: 'later' }];
    expect(pathArc(stages, false)).toEqual({ travel: 1, ...stageArc(1, 3) });
    const walked = [{ state: 'done' }, { state: 'done' }, { state: 'done' }];
    expect(pathArc(walked, true)).toEqual({ travel: 2, ...stageArc(2, 3) });
    expect(pathArc([], false)).toEqual({ travel: 0, ...stageArc(0, 1) });
  });
});
