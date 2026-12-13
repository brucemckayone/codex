/**
 * pickNextPractices (Codex-4mxee.3.4): "Your portal names its next practice".
 * Pure, no database: the batched loader hands it the portals' stages, their
 * published practices and the person's completions.
 *
 * Pins: course order (stage, then practice, a tie by content id); a done
 * practice is skipped; every practice done, or none, is no next; a stage's
 * number counts every stage of the portal, an empty one too; one portal's
 * rows never answer for another.
 */

import { describe, expect, it } from 'vitest';
import {
  type NextPracticeCandidate,
  type NextPracticeStage,
  pickNextPractices,
} from '../journey-card-fields';

const A = 'course-a';
const B = 'course-b';

function stage(
  id: string,
  courseId: string,
  sortOrder: number,
  name = id
): NextPracticeStage {
  return { id, courseId, name, sortOrder };
}

function practice(
  contentId: string,
  courseId: string,
  stageId: string,
  sortOrder: number
): NextPracticeCandidate {
  return { contentId, courseId, stageId, sortOrder };
}

describe('pickNextPractices', () => {
  it('picks the first practice not done, by stage then practice order', () => {
    const stages = [stage('s2', A, 1, 'The descent'), stage('s1', A, 0)];
    const practices = [
      practice('p3', A, 's2', 0),
      practice('p2', A, 's1', 1),
      practice('p1', A, 's1', 0),
    ];

    const next = pickNextPractices(stages, practices, new Set(['p1', 'p2']));

    expect(next.get(A)).toEqual({
      practice: practices[0],
      stage: { id: 's2', name: 'The descent', number: 2 },
    });
  });

  it('a practice done out of order is skipped, the first not done wins', () => {
    const stages = [stage('s1', A, 0)];
    const practices = [
      practice('p1', A, 's1', 0),
      practice('p2', A, 's1', 1),
      practice('p3', A, 's1', 2),
    ];

    const next = pickNextPractices(stages, practices, new Set(['p2']));

    expect(next.get(A)?.practice.contentId).toBe('p1');
  });

  it('has no next when every practice is done, or there are none', () => {
    const stages = [stage('s1', A, 0), stage('s9', B, 0)];
    const practices = [practice('p1', A, 's1', 0)];

    const next = pickNextPractices(stages, practices, new Set(['p1']));

    expect(next.has(A)).toBe(false);
    expect(next.has(B)).toBe(false);
  });

  it('numbers a stage among ALL the portal’s stages, an empty one included', () => {
    // s1 has no published practice yet; the portal's page still shows it as
    // Stage I, so the next one in s2 is Stage II.
    const stages = [stage('s1', A, 0), stage('s2', A, 1)];
    const practices = [practice('p1', A, 's2', 0)];

    const next = pickNextPractices(stages, practices, new Set());

    expect(next.get(A)?.stage.number).toBe(2);
  });

  it('breaks a sort-order tie by content id, so the answer is stable', () => {
    const stages = [stage('s1', A, 0)];
    const practices = [practice('pb', A, 's1', 0), practice('pa', A, 's1', 0)];

    const next = pickNextPractices(stages, practices, new Set());

    expect(next.get(A)?.practice.contentId).toBe('pa');
  });

  it('keeps portals apart: each answers from its own stages and practices', () => {
    const stages = [stage('a1', A, 0), stage('b1', B, 0), stage('b2', B, 1)];
    const practices = [
      practice('pa', A, 'a1', 0),
      practice('pb1', B, 'b1', 0),
      practice('pb2', B, 'b2', 0),
    ];

    const next = pickNextPractices(stages, practices, new Set(['pb1']));

    expect(next.get(A)?.practice.contentId).toBe('pa');
    expect(next.get(A)?.stage.number).toBe(1);
    expect(next.get(B)?.practice.contentId).toBe('pb2');
    expect(next.get(B)?.stage.number).toBe(2);
  });

  it('ignores a practice whose stage it was not given (a deleted stage)', () => {
    const stages = [stage('s2', A, 1)];
    const practices = [practice('p0', A, 's1', 0), practice('p1', A, 's2', 0)];

    const next = pickNextPractices(stages, practices, new Set());

    expect(next.get(A)?.practice.contentId).toBe('p1');
    expect(next.get(A)?.stage.number).toBe(1);
  });
});
