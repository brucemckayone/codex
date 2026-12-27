import { describe, expect, it } from 'vitest';

import { ourQuestions, questionsToShow } from './questions';

const one = (id: string, order: number) => ({
  id,
  question: `${id}?`,
  answer: id,
  order,
});

describe('the questions under the plans', () => {
  it('of ours are six, each with its own place', () => {
    const ours = ourQuestions();
    expect(new Set(ours.map((item) => item.id)).size).toBe(6);
    expect(ours.map((item) => item.order)).toEqual([0, 1, 2, 3, 4, 5]);
    for (const { question, answer } of ours) {
      expect(question).toBeTruthy();
      expect(answer).toBeTruthy();
    }
  });
});

describe('what stands under the plans', () => {
  it('is what the space wrote, and none of ours beside it', () => {
    const theirs = [one('a', 0)];
    expect(questionsToShow(theirs)).toEqual(theirs);
  });

  it('is ours where it wrote none', () => {
    expect(questionsToShow([])).toEqual(ourQuestions());
  });

  it('is nothing where they could not be read', () => {
    expect(questionsToShow(null)).toEqual([]);
    expect(questionsToShow(undefined)).toEqual([]);
  });
});
