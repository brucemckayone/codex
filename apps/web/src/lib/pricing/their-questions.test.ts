import { expect, it, vi } from 'vitest';

const ask = vi.hoisted(() => vi.fn());
vi.mock('$lib/remote/pricing-questions.remote', () => ({
  getPricingQuestions: ask,
}));

import { theirQuestions } from './their-questions';

it('is what the space answered: some, or none', async () => {
  const own = [{ id: 'a', question: 'May I leave?', answer: 'Yes', order: 0 }];
  ask.mockResolvedValueOnce(own);
  expect(await theirQuestions('hollow-oak')).toEqual(own);
  expect(ask).toHaveBeenCalledExactlyOnceWith('hollow-oak');
  ask.mockResolvedValueOnce([]);
  expect(await theirQuestions('hollow-oak')).toEqual([]);
});

it.each([
  ['it could not be read', () => Promise.resolve(null)],
  ['the answer is no list', () => Promise.resolve(undefined)],
  ['there is no line', () => Promise.reject(new TypeError('Failed to fetch'))],
])('is null, never "none", when %s', async (_, answer) => {
  ask.mockImplementationOnce(answer);
  expect(await theirQuestions('hollow-oak')).toBeNull();
});
