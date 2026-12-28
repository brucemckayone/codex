/**
 * The moves on a path. Each test names its stages A, B, C and its practices by
 * a letter, and says the whole path before and after, so nothing can be lost or
 * doubled without a test seeing it.
 */
import { portalDocSchema } from '@codex/validation';
import { describe, expect, it } from 'vitest';
import { blankPortal } from '../blank';
import { MOST } from '../limits';
import {
  addStages,
  drawnTo,
  freshStage,
  letTry,
  longestStage,
  minutesIn,
  movePiece,
  moveStage,
  namesIn,
  placePiece,
  putPieceBack,
  putStageBack,
  stageWith,
  stepPiece,
  swapPiece,
  takePieceOut,
  takeStageOut,
} from '../path';

/** 'A:ab B: C:c' */
const path = (words: string) => ({
  stages: words.split(' ').map((word) => {
    const [id = '', pieces = ''] = word.split(':');
    return {
      ...freshStage(id),
      id,
      practices: [...pieces].map((content) => ({ content, tryIt: false })),
    };
  }),
});
const said = ({ stages }: ReturnType<typeof path>) =>
  stages
    .map((s) => `${s.id}:${s.practices.map((p) => p.content).join('')}`)
    .join(' ');

describe('names from a list', () => {
  it('takes one a line, without its numbers and dots', () => {
    expect(
      namesIn('1. The gate\r\n2) Down\n\n  - Salt\n• Back up \n3 days of rain')
    ).toEqual(['The gate', 'Down', 'Salt', 'Back up', '3 days of rain']);
  });
});

describe('stages', () => {
  it('adds at the end, or after one', () => {
    const p = path('A: B:');
    addStages(p, [{ ...freshStage(), id: 'C' }]);
    addStages(p, [{ ...freshStage(), id: 'X' }], 'A');
    expect(said(p)).toBe('A: X: B: C:');
  });

  it('gives every new one an id of its own that the server takes', () => {
    const doc = blankPortal('Ash');
    const ids = addStages(doc, ['One', 'Two'].map(freshStage));
    expect(new Set(ids).size).toBe(2);
    expect(portalDocSchema.safeParse(doc).success).toBe(true);
  });

  it('stops where the server would refuse, so the draft can still be saved', () => {
    const doc = blankPortal('Ash');
    const many = Array.from({ length: MOST.stages + 40 }, (_, i) =>
      freshStage(`Stage ${i}`)
    );
    expect(addStages(doc, many)).toHaveLength(MOST.stages);
    expect(addStages(doc, [freshStage('One more')])).toEqual([]);
    expect(portalDocSchema.safeParse(doc).success).toBe(true);
    // And that it is the server's own number, not one below it.
    doc.stages.push(freshStage('One more'));
    expect(portalDocSchema.safeParse(doc).success).toBe(false);
  });

  it.each([
    ['A', 0, 'A: B: C:', -1],
    ['A', 1, 'A: B: C:', -1],
    ['A', 2, 'B: A: C:', 1],
    ['A', 3, 'B: C: A:', 2],
    ['C', 0, 'C: A: B:', 0],
    ['C', 3, 'A: B: C:', -1],
    ['B', 9, 'A: B: C:', -1],
    ['?', 0, 'A: B: C:', -1],
  ])('moves %s into gap %i', (id, gap, after, at) => {
    const p = path('A: B: C:');
    expect(moveStage(p, id, gap)).toBe(at);
    expect(said(p)).toBe(after);
  });

  it('comes back where it was, once', () => {
    const p = path('A:a B:bc C:');
    const taken = takeStageOut(p, 'B');
    expect(said(p)).toBe('A:a C:');
    if (!taken) throw new Error('nothing was taken');
    putStageBack(p, taken);
    putStageBack(p, taken);
    expect(said(p)).toBe('A:a B:bc C:');
  });

  it('comes back without a practice that was put elsewhere since', () => {
    const p = path('A: B:bc');
    const taken = takeStageOut(p, 'B');
    placePiece(p, 'b', 'A');
    if (!taken) throw new Error('nothing was taken');
    putStageBack(p, taken);
    expect(said(p)).toBe('A:b B:c');
  });
});

describe('a practice', () => {
  it.each([
    ['A', 'a', 'A', 0, 'A:abc B:d'],
    ['A', 'a', 'A', 1, 'A:abc B:d'],
    ['A', 'a', 'A', 2, 'A:bac B:d'],
    ['A', 'a', 'A', 3, 'A:bca B:d'],
    ['A', 'c', 'A', 0, 'A:cab B:d'],
    ['A', 'b', 'B', 0, 'A:ac B:bd'],
    ['A', 'b', 'B', 1, 'A:ac B:db'],
    ['A', 'b', 'B', 9, 'A:ac B:db'],
    ['A', 'b', '?', 0, 'A:abc B:d'],
    ['B', 'b', 'A', 0, 'A:abc B:d'],
  ])('from %s, %s into %s at gap %i', (from, content, stage, gap, after) => {
    const p = path('A:abc B:d');
    const changed = movePiece(p, { stage: from, content }, { stage, gap });
    expect(said(p)).toBe(after);
    expect(changed).toBe(after !== 'A:abc B:d');
  });

  it('keeps what was said of it when it moves', () => {
    const p = path('A:a B:');
    letTry(p, { stage: 'A', content: 'a' }, true);
    movePiece(p, { stage: 'A', content: 'a' }, { stage: 'B', gap: 0 });
    expect(p.stages[1]?.practices).toEqual([{ content: 'a', tryIt: true }]);
  });

  it('that came across twice is one again once it is moved', () => {
    const p = path('A:xa B:bxc C:x');
    movePiece(p, { stage: 'A', content: 'x' }, { stage: 'B', gap: 3 });
    expect(said(p)).toBe('A:a B:bcx C:');
  });

  it('goes by step to the end of its stage, and on into the next', () => {
    const p = path('A:ab B: C:c');
    const steps: string[] = [];
    let spot: ReturnType<typeof stepPiece> = { stage: 'A', content: 'a' };
    while (spot) {
      spot = stepPiece(p, spot, 1);
      if (spot) steps.push(said(p));
    }
    expect(steps).toEqual([
      'A:ba B: C:c',
      'A:b B:a C:c',
      'A:b B: C:ac',
      'A:b B: C:ca',
    ]);
    expect(stepPiece(p, { stage: 'C', content: 'c' }, -1)?.stage).toBe('B');
    expect(said(p)).toBe('A:b B:c C:a');
    expect(stepPiece(p, { stage: 'A', content: 'b' }, -1)).toBeNull();
    expect(said(p)).toBe('A:b B:c C:a');
  });

  it('is chosen into a stage, and from another stage it moves', () => {
    const p = path('A:a B:b');
    expect(placePiece(p, 'n', 'A')).toBe(true);
    expect(placePiece(p, 'b', 'A')).toBe(true);
    expect(placePiece(p, 'b', 'A')).toBe(false);
    expect(said(p)).toBe('A:anb B:');
    expect(stageWith(p, 'b')?.id).toBe('A');
    expect(stageWith(p, 'z')).toBeUndefined();
  });

  it('is not put where the server would refuse it', () => {
    const p = path('A: B:b');
    const [stage] = p.stages;
    if (!stage) throw new Error('no stage');
    stage.practices = Array.from({ length: MOST.practices }, (_, i) => ({
      content: `p${i}`,
      tryIt: false,
    }));
    expect(placePiece(p, 'n', 'A')).toBe(false);
    expect(placePiece(p, 'b', 'A')).toBe(false);
    expect(p.stages[1]?.practices).toHaveLength(1);
    // Within the full stage it may still be moved.
    expect(
      movePiece(p, { stage: 'A', content: 'p0' }, { stage: 'A', gap: 2 })
    ).toBe(true);
    expect(stage.practices).toHaveLength(MOST.practices);
  });

  it('comes back where it was, unless it is in the portal already', () => {
    const p = path('A:abc B:');
    const taken = takePieceOut(p, { stage: 'A', content: 'b' });
    expect(said(p)).toBe('A:ac B:');
    if (!taken) throw new Error('nothing was taken');
    expect(putPieceBack(p, taken)).toBe(true);
    expect(putPieceBack(p, taken)).toBe(false);
    expect(said(p)).toBe('A:abc B:');
    takeStageOut(p, 'A');
    expect(putPieceBack(p, taken)).toBe(false);
  });

  it('is changed for another in the same place', () => {
    const p = path('A:abc B:d');
    letTry(p, { stage: 'A', content: 'b' }, true);
    expect(swapPiece(p, { stage: 'A', content: 'b' }, 'n')).toBe(true);
    expect(p.stages[0]?.practices[1]).toEqual({ content: 'n', tryIt: false });
    // One that is elsewhere on the path comes from there.
    swapPiece(p, { stage: 'A', content: 'n' }, 'd');
    expect(said(p)).toBe('A:adc B:');
    swapPiece(p, { stage: 'A', content: 'c' }, 'a');
    expect(said(p)).toBe('A:da B:');
    expect(swapPiece(p, { stage: 'A', content: 'a' }, 'a')).toBe(false);
    expect(swapPiece(p, { stage: 'B', content: 'a' }, 'z')).toBe(false);
  });
});

describe('how long it is', () => {
  const pieces = {
    a: { minutes: 30 },
    b: { minutes: 10 },
    c: { minutes: null },
  };
  it('counts the lengths that are known, and draws the others small', () => {
    const p = path('A:ab B:bc C:');
    const [a, b, c] = p.stages as [never, never, never];
    expect([a, b, c].map((s) => minutesIn(s, pieces))).toEqual([40, 10, 0]);
    const longest = longestStage(p, pieces);
    expect(drawnTo(a, pieces, longest)).toEqual({ share: 1, parts: [30, 10] });
    expect(drawnTo(b, pieces, longest)).toEqual({
      share: 15 / 40,
      parts: [10, 5],
    });
    expect(drawnTo(c, pieces, longest)).toEqual({ share: 0, parts: [] });
  });
  it('does not draw one short stage as if it were long', () => {
    const p = path('A:b');
    expect(drawnTo(p.stages[0] as never, pieces, 10).share).toBe(0.5);
  });
});
