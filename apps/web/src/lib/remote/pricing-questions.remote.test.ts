// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';

const { read, warn, error } = vi.hoisted(() => ({
  read: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));
vi.mock('$lib/observability', () => ({ logger: { warn, error } }));
vi.mock('$lib/server/api', () => ({
  createServerApi: () => ({ org: { getPublicPricingQuestions: read } }),
}));
vi.mock('$app/server', () => ({
  getRequestEvent: () => ({ platform: { env: {} }, cookies: {} }),
  // Tagged, as Kit's own: it refuses a module whose exports are not remote.
  query: (_schema: unknown, run: (slug: string) => unknown) =>
    Object.assign((slug: string) => run(slug), {
      __: { type: 'query', id: '', name: '' },
    }),
}));

import { ApiError } from '$lib/api/errors';
import { getPricingQuestions } from './pricing-questions.remote';

afterEach(() => vi.resetAllMocks());

it("is the space's own, asked for by its slug, and only of the public address", async () => {
  const own = [{ id: 'a', question: 'May I leave?', answer: 'Yes', order: 0 }];
  read.mockResolvedValue({ questions: own });
  expect(await getPricingQuestions('hollow-oak')).toEqual(own);
  expect(read).toHaveBeenCalledExactlyOnceWith('hollow-oak');
  expect(warn).not.toHaveBeenCalled();
});

it('is an empty list for a space that wrote none', async () => {
  read.mockResolvedValue({ questions: [] });
  expect(await getPricingQuestions('hollow-oak')).toEqual([]);
});

it.each([
  ['a refusal', new ApiError(403, 'Forbidden', 'FORBIDDEN')],
  ['no such space', new ApiError(404, 'Not found', 'NOT_FOUND')],
  ['a failure', new ApiError(500, 'Down', 'INTERNAL_ERROR')],
  ['no line', new TypeError('fetch failed')],
])('is null for %s, said in the log and never as an alert', async (_, why) => {
  read.mockRejectedValue(why);
  expect(await getPricingQuestions('hollow-oak')).toBeNull();
  expect(warn).toHaveBeenCalledExactlyOnceWith(
    'Pricing questions not loaded',
    expect.objectContaining({ slug: 'hollow-oak', error: why.message })
  );
  expect(error).not.toHaveBeenCalled();
});
