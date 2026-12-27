// @vitest-environment node

/**
 * Going into a portal, from the page: asked for only when the server said
 * there is something to write, and every refusal comes back as a word the
 * page can put into a sentence.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CourseDashboardData } from '$lib/journeys/types';

const warn = vi.hoisted(() => vi.fn());
vi.mock('$lib/observability', () => ({
  logger: {
    startTimer: vi.fn(() => ({ end: vi.fn() })),
    warn,
    error: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}));
// The suite's setup mocks the client; the paths and the refusals are its own.
vi.mock('$lib/server/api', async () => vi.importActual('$lib/server/api'));
const event = vi.hoisted(() => ({
  platform: { env: {} },
  cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
  url: new URL('http://space.lvh.me:3000/journeys/bone-deep/dashboard'),
  locals: {} as { user?: { id: string } },
}));
// Marked as SvelteKit marks one: it checks every export of a remote file.
const remote =
  (type: string) => (_schema: unknown, fn: (...args: unknown[]) => unknown) =>
    Object.assign((...args: unknown[]) => fn(...args), {
      __: { type, id: '', name: '' },
    });
vi.mock('$app/server', () => ({
  command: remote('command'),
  query: remote('query'),
  form: remote('form'),
  getRequestEvent: () => event,
}));
const orgCopy = vi.hoisted(() => ({
  has: vi.fn(() => true),
  refresh: vi.fn(async () => true),
}));
vi.mock('$lib/org-copy/org-copy.svelte', () => ({ orgCopy }));

const { markPracticeComplete, takeBackPractice } = vi.hoisted(() => ({
  markPracticeComplete: vi.fn(),
  takeBackPractice: vi.fn(),
}));
vi.mock('$lib/collections', () => ({ markPracticeComplete, takeBackPractice }));

const { enterPortal } = await import('./inside.remote');
const { goIn, takeBack, tickOff } = await import('$lib/portals/inside/entry');

const COURSE = '2c000000-0000-4000-8000-000000000001';
const ORG = '33333333-3333-4333-8333-333333333333';
const entry = (first: boolean, finished: unknown[] = []) => ({
  enrolledAt: '2026-05-01T10:00:00.000Z',
  first,
  finished,
});

let asked: { path: string; method: string | undefined }[] = [];
function workerAnswers(status: number, body: unknown) {
  asked = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input);
      asked.push({ path: url.pathname, method: init?.method });
      return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    })
  );
}

const dashboard = (needsEntry?: boolean) =>
  ({
    course: { id: COURSE, organizationSlug: 'space' },
    enrollment: { courseId: COURSE, needsEntry },
    stages: [],
    completions: [],
  }) as unknown as CourseDashboardData;

beforeEach(() => {
  event.locals = { user: { id: 'u1' } };
  orgCopy.has.mockReturnValue(true);
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllGlobals());

describe('enterPortal', () => {
  it("answers the worker's own answer", async () => {
    workerAnswers(200, { data: entry(true) });
    expect(await enterPortal({ courseId: COURSE })).toEqual({
      ok: true,
      ...entry(true),
    });
    expect(asked).toEqual([
      { path: `/api/journeys/courses/${COURSE}/entry`, method: 'POST' },
    ]);
  });

  it('asks nothing of the worker for somebody signed out', async () => {
    workerAnswers(200, { data: entry(true) });
    event.locals = {};
    expect(await enterPortal({ courseId: COURSE })).toEqual({
      ok: false,
      why: 'signedOut',
    });
    expect(asked).toEqual([]);
  });

  it.each([
    [401, 'signedOut'],
    [403, 'closed'],
    [404, 'gone'],
    [409, 'changed'],
    [429, 'busy'],
    [500, 'failed'],
    [400, 'failed'],
  ])('puts a %i into the word %s', async (status, why) => {
    workerAnswers(status, { error: { code: 'X', message: 'no' } });
    expect(await enterPortal({ courseId: COURSE })).toEqual({ ok: false, why });
  });

  it('logs the one that is not an answer, since nothing throws', async () => {
    workerAnswers(500, { error: { code: 'X', message: 'no' } });
    await enterPortal({ courseId: COURSE });
    expect(warn).toHaveBeenCalledWith(
      'Inside: going in was not written',
      expect.objectContaining({ courseId: COURSE, status: 500 })
    );
  });
});

describe('goIn', () => {
  it.each([
    [false],
    [undefined],
  ])('asks nothing when the server says %s', async (needsEntry) => {
    workerAnswers(200, { data: entry(true) });
    expect(await goIn(dashboard(needsEntry), ORG)).toBeNull();
    expect(asked).toEqual([]);
  });

  it.each([
    ['the first time', entry(true), 1],
    ['when it settles that they finished', entry(false, [{}]), 1],
    ['not when nothing was written', entry(false), 0],
  ])("reads this tab's activity again: %s", async (_name, answer, times) => {
    workerAnswers(200, { data: answer });
    await goIn(dashboard(true), ORG);
    expect(orgCopy.refresh.mock.calls).toEqual(
      times ? [[{ id: ORG, slug: 'space' }, ['activity']]] : []
    );
  });

  it('reads nothing again that this browser does not hold', async () => {
    orgCopy.has.mockReturnValue(false);
    workerAnswers(200, { data: entry(true) });
    await goIn(dashboard(true), ORG);
    expect(orgCopy.refresh).not.toHaveBeenCalled();
  });

  it('never rejects: the portal plays all the same', async () => {
    workerAnswers(403, { error: { code: 'FORBIDDEN', message: 'no' } });
    expect(await goIn(dashboard(true), ORG)).toEqual({
      ok: false,
      why: 'closed',
    });
    expect(orgCopy.refresh).not.toHaveBeenCalled();
  });
});

describe('tickOff', () => {
  it("ticks it here, answers what it finished, and reads this tab's activity again", async () => {
    const done = { courseId: COURSE, title: 'Bone Deep', completedAt: 'x' };
    markPracticeComplete.mockResolvedValue([done]);
    expect(await tickOff(dashboard(), ORG, 'piece', 'auto')).toEqual([done]);
    expect(markPracticeComplete).toHaveBeenCalledWith('piece', 'auto');
    expect(orgCopy.refresh.mock.calls).toEqual([
      [{ id: ORG, slug: 'space' }, ['activity']],
    ]);
  });

  it('reads it only once the server has the tick', () => {
    markPracticeComplete.mockReturnValue(new Promise(() => {}));
    void tickOff(dashboard(), ORG, 'piece');
    expect(orgCopy.refresh).not.toHaveBeenCalled();
  });
});

describe('takeBack', () => {
  it("reads this tab's activity again once it is gone, and once it is back", async () => {
    takeBackPractice.mockResolvedValue(async () => true);
    const undo = await takeBack(dashboard(), ORG, 'piece');
    expect(takeBackPractice).toHaveBeenCalledWith('piece');
    expect(orgCopy.refresh).toHaveBeenCalledTimes(1);
    expect(await undo?.()).toBe(true);
    expect(orgCopy.refresh).toHaveBeenCalledTimes(2);
  });

  it('answers null, and reads nothing, when it could not be taken back', async () => {
    takeBackPractice.mockResolvedValue(null);
    expect(await takeBack(dashboard(), ORG, 'piece')).toBeNull();
    expect(orgCopy.refresh).not.toHaveBeenCalled();
  });
});
