/**
 * A practice's part on the inside of a portal (Codex-4mxee review S4): only
 * an answered no withholds the stream. A view check that FAILED is not a no:
 * the part fails (`{ ok: false }`, the page's Try again), and it is logged.
 */
import { describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({
  canView: (async () => true) as () => Promise<boolean>,
  logged: [] as string[],
}));

vi.mock('$lib/server/journeys/round-d-seam', () => ({
  fetchInCoursePractice: async () => ({
    practice: { contentId: 'piece-1', contentType: 'video' },
    streamingUrl: 'https://stream.test/piece-1.m3u8',
    waveformUrl: null,
    bodyHtml: null,
    bodyUnavailable: false,
    initialProgressSeconds: 0,
  }),
  resolveCanView: () => seen.canView(),
}));
vi.mock('$lib/server/read-failure', () => ({
  logReadFailure: (message: string) => {
    seen.logged.push(message);
  },
}));

const { readInsidePractice } = await import('./inside-reads');

const read = () => readInsidePractice({} as never, 'course-1', 'arriving');

describe('readInsidePractice: the view check', () => {
  it('a yes hands the stream', async () => {
    seen.canView = async () => true;
    expect(await read()).toMatchObject({
      ok: true,
      value: { streamingUrl: 'https://stream.test/piece-1.m3u8' },
    });
  });

  it('an answered no keeps the page and withholds the stream', async () => {
    seen.canView = async () => false;
    expect(await read()).toMatchObject({
      ok: true,
      value: { streamingUrl: null },
    });
  });

  it('a check that failed fails the part, and is logged', async () => {
    seen.logged.length = 0;
    seen.canView = async () => {
      throw new Error('429');
    };
    expect(await read()).toEqual({ ok: false });
    expect(seen.logged).toEqual(['Inside: the view check was not read']);
  });
});
