/**
 * What somebody writes down in a portal, on its routes: that they have gone
 * in, and each practice they tick off. The person comes from the session, a
 * refusal reaches them as one, and their own version moves only when
 * something was written (their other tabs then read their portals again).
 *
 * `procedure()` is shimmed as in `journeys-shell-bumps.test.ts`; the policy
 * the route declares is read from the same shim.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface ProcedureConfig {
  policy: { auth?: string };
  successStatus?: number;
  handler: (ctx: unknown) => Promise<unknown>;
}
interface ShimRequest {
  req: { param: () => Record<string, string>; json: () => Promise<unknown> };
  get: (key: string) => unknown;
  json: (body: unknown, status?: number) => unknown;
}

const invalidateUserLibrary = vi.hoisted(() => vi.fn());
vi.mock('@codex/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codex/cache')>()),
  invalidateUserLibrary,
}));
const policyOf = vi.hoisted(() => ({ last: undefined as unknown }));
vi.mock('@codex/worker-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/worker-utils')>();
  const shim = (config: ProcedureConfig) => async (c: ShimRequest) => {
    policyOf.last = { ...config.policy, status: config.successStatus };
    return c.json({
      data: await config.handler({
        user: { id: 'the-session-user' },
        input: {
          params: c.req.param(),
          body: await c.req.json().catch(() => undefined),
        },
        services: c.get('__testServices'),
        env: { CACHE_KV: {} },
        executionCtx: { waitUntil: () => {} },
        obs: undefined,
      }),
    });
  };
  return { ...actual, procedure: shim, multipartProcedure: shim };
});

// Below the mocks on purpose: see `journeys-shell-bumps.test.ts`.
import { ForbiddenError, InternalServiceError } from '@codex/service-errors';
import { Hono } from 'hono';
import journeys from '../journeys';

const COURSE_ID = '2c000000-0000-4000-8000-000000000001';
const DONE = {
  courseId: COURSE_ID,
  title: 'Bone Deep',
  completedAt: '2026-05-05T10:00:00.000Z',
};
const entry = (first: boolean, finished: (typeof DONE)[] = []) => ({
  enrolledAt: '2026-05-01T10:00:00.000Z',
  first,
  finished,
});

const CONTENT_ID = '3c000000-0000-4000-8000-000000000001';
const tick = (first: boolean, finished: (typeof DONE)[] = []) => ({
  contentId: CONTENT_ID,
  completedAt: '2026-05-05T10:00:00.000Z',
  source: 'manual',
  first,
  finished,
});

const enterPortal = vi.fn();
const recordPracticeCompletion = vi.fn();
const mayTick = vi.fn();
const takeBackPractice = vi.fn();
function send(method: 'POST' | 'DELETE', path: string, body?: unknown) {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    c.set('__testServices', {
      courseJourney: {
        enterPortal,
        recordPracticeCompletion,
        takeBackPractice,
      },
      access: { mayTick },
    });
    await next();
  });
  app.route('/api/journeys', journeys);
  app.onError((error, c) =>
    c.json({}, (error as unknown as { statusCode: 403 | 500 }).statusCode)
  );
  return app.request(`/api/journeys${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const goIn = () => send('POST', `/courses/${COURSE_ID}/entry`);
const tickOff = (completedAt?: string) =>
  send('POST', '/practices/completions', {
    contentId: CONTENT_ID,
    source: 'manual',
    completedAt,
  });
const takeBack = () => send('DELETE', `/practices/completions/${CONTENT_ID}`);

beforeEach(() => {
  enterPortal.mockReset();
  recordPracticeCompletion.mockReset();
  mayTick.mockReset().mockResolvedValue(true);
  takeBackPractice.mockReset();
  invalidateUserLibrary.mockReset();
});

describe('POST /courses/:courseId/entry', () => {
  it('needs somebody signed in, and is about nobody else', async () => {
    enterPortal.mockResolvedValue(entry(true));
    const res = await goIn();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: entry(true) });
    expect(policyOf.last).toMatchObject({ auth: 'required' });
    expect(enterPortal.mock.calls).toEqual([['the-session-user', COURSE_ID]]);
  });

  it.each([
    ['the first time', entry(true), 1],
    ['when it settles that they finished', entry(false, [DONE]), 1],
    ['not when they were there already', entry(false), 0],
  ])("moves the person's version: %s", async (_name, answer, times) => {
    enterPortal.mockResolvedValue(answer);
    await goIn();
    expect(invalidateUserLibrary).toHaveBeenCalledTimes(times);
    if (times) {
      expect(invalidateUserLibrary.mock.calls[0]?.[0]).toMatchObject({
        userId: 'the-session-user',
      });
    }
  });

  it('refuses with 403, and moves nothing', async () => {
    enterPortal.mockRejectedValue(new ForbiddenError('closed'));
    expect((await goIn()).status).toBe(403);
    expect(invalidateUserLibrary).not.toHaveBeenCalled();
  });

  it('moves it when the write failed and may still have landed', async () => {
    enterPortal.mockRejectedValue(new InternalServiceError('lost'));
    expect((await goIn()).status).toBe(500);
    expect(invalidateUserLibrary).toHaveBeenCalledTimes(1);
  });
});

describe('POST /practices/completions', () => {
  it('answers the portals it finished, and moves their version', async () => {
    recordPracticeCompletion.mockResolvedValue(tick(true, [DONE]));
    const res = await tickOff();
    expect(await res.json()).toEqual({ data: tick(true, [DONE]) });
    expect(recordPracticeCompletion.mock.calls).toEqual([
      ['the-session-user', CONTENT_ID, 'manual', undefined],
    ]);
    expect(invalidateUserLibrary).toHaveBeenCalledTimes(1);
  });

  it('moves nothing for a repeat', async () => {
    recordPracticeCompletion.mockResolvedValue(tick(false));
    expect((await tickOff()).status).toBe(200);
    expect(invalidateUserLibrary).not.toHaveBeenCalled();
  });

  it('refuses a piece that is not open to them, before anything is written', async () => {
    mayTick.mockResolvedValue(false);
    expect((await tickOff()).status).toBe(403);
    expect(mayTick.mock.calls).toEqual([['the-session-user', CONTENT_ID]]);
    expect(recordPracticeCompletion).not.toHaveBeenCalled();
    expect(invalidateUserLibrary).not.toHaveBeenCalled();
  });
});

describe('a tick put back on the day it had', () => {
  it('carries that day to the service', async () => {
    recordPracticeCompletion.mockResolvedValue(tick(true));
    await tickOff('2026-03-04T10:00:00.000Z');
    expect(recordPracticeCompletion.mock.calls[0]?.[3]).toEqual(
      new Date('2026-03-04T10:00:00Z')
    );
  });
});

describe('DELETE /practices/completions/:contentId', () => {
  it("takes the signed-in person's own tick back, without asking for access", async () => {
    takeBackPractice.mockResolvedValue(true);
    expect((await takeBack()).status).toBe(200); // (the shim's; 204 is declared)
    expect(policyOf.last).toMatchObject({ auth: 'required', status: 204 });
    expect(takeBackPractice.mock.calls).toEqual([
      ['the-session-user', CONTENT_ID],
    ]);
    expect(mayTick).not.toHaveBeenCalled();
    expect(invalidateUserLibrary).toHaveBeenCalledTimes(1);
  });

  it('is no mistake when there was none, and moves nothing', async () => {
    takeBackPractice.mockResolvedValue(false);
    expect((await takeBack()).status).toBe(200);
    expect(invalidateUserLibrary).not.toHaveBeenCalled();
  });
});
