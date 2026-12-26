import { beforeEach, describe, expect, it, vi } from 'vitest';

const getPricingFaq = vi.hoisted(() => vi.fn());
vi.mock('$lib/remote/branding.remote', () => ({ getPricingFaq }));

import { ourQuestions, questionsToShow, readQuestions } from './questions';

const one = (id: string, order: number) => ({
  id,
  question: `${id}?`,
  answer: id,
  order,
});

describe('the questions under the plans', () => {
  // In braces: vitest calls whatever a hook gives back, once the test is over.
  beforeEach(() => {
    getPricingFaq.mockReset();
  });

  it('are the space’s own, in their order', async () => {
    getPricingFaq.mockResolvedValue([one('b', 2), one('a', 1)]);
    const own = await readQuestions('org');
    expect(own?.map((item) => item.id)).toEqual(['a', 'b']);
    expect(getPricingFaq).toHaveBeenCalledExactlyOnceWith('org');
  });

  it.each([
    ['it wrote none', () => Promise.resolve([])],
    ['it answers nothing', () => Promise.resolve(null)],
    ['they could not be read', () => Promise.reject(new Error('no'))],
  ])('are ours when %s', async (_, answer) => {
    getPricingFaq.mockImplementation(answer);
    expect(await readQuestions('org')).toBeNull();
  });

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
