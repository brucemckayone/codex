/**
 * A practice's part on the inside of a portal (Codex-4mxee review S4): only
 * an answered no withholds the stream. A view check that FAILED is not a no:
 * the part fails (`{ ok: false }`, the page's Try again), and it is logged.
 */
import { describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({
  canView: (async () => true) as () => Promise<boolean>,
  logged: [] as string[],
  part: {} as object,
}));

vi.mock('$lib/server/journeys/round-d-seam', () => ({
  fetchInCoursePractice: async () => ({
    practice: { contentId: 'piece-1', contentType: 'video' },
    streamingUrl: 'https://stream.test/piece-1.m3u8',
    waveformUrl: null,
    bodyHtml: null,
    bodyUnavailable: false,
    initialProgressSeconds: 0,
    ...seen.part,
  }),
  resolveCanView: () => seen.canView(),
}));
vi.mock('$lib/server/read-failure', () => ({
  logReadFailure: (message: string) => {
    seen.logged.push(message);
  },
}));

const { readInsideAbout, readInsidePractice } = await import('./inside-reads');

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

describe('readInsidePractice: one for the team', () => {
  it('is shut, with no stream, and nothing more is asked', async () => {
    seen.part = { shut: 'team', streamingUrl: null };
    seen.canView = async () => {
      throw new Error('asked');
    };
    expect(await read()).toMatchObject({
      ok: true,
      value: { shut: 'team', streamingUrl: null, bodyHtml: null },
    });
    seen.part = {};
    seen.canView = async () => true;
    expect(await read()).toMatchObject({ ok: true, value: { shut: null } });
  });
});

describe('readInsidePractice: what the piece says of itself', () => {
  it('its description in plain words, and its topics', async () => {
    seen.part = {
      description: JSON.stringify({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Slow down.' }],
          },
        ],
      }),
      topics: [{ name: 'Healing', slug: 'healing' }],
    };
    expect(await read()).toMatchObject({
      value: {
        description: 'Slow down.',
        topics: [{ name: 'Healing', slug: 'healing' }],
      },
    });
  });

  it('none of either, and an older worker that sends neither', async () => {
    for (const part of [{ description: null, topics: [] }, {}]) {
      seen.part = part;
      expect(await read()).toMatchObject({
        value: { description: null, topics: [] },
      });
    }
  });
});

describe('readInsideAbout: the words and the picture', () => {
  const drawn = (name: string) => ({
    paper: `/${name}-paper.webp`,
    dark: `/${name}-dark.webp`,
    inks: 'ink1',
  });
  const about = async (mine: object | null, card: object | null) => {
    const answer = await readInsideAbout(
      {
        access: {
          listEnrolledCourses: async () =>
            mine && [{ course: { id: 'c1', title: 'Bone Deep', ...mine } }],
          listPublishedJourneys: async () =>
            card && [{ courseId: 'c1', ...card }],
        },
      } as never,
      'org-1',
      'c1'
    );
    if (answer.ok === false) throw new Error('not read');
    const { kicker, cover, engraving } = answer.value;
    return { kicker, cover, engraving };
  };

  it('are the portal’s own', async () => {
    const own = {
      kicker: 'Six weeks',
      coverImageUrl: '/a.webp',
      coverEngraving: drawn('a'),
    };
    const said = {
      kicker: 'Six weeks',
      cover: '/a.webp',
      engraving: drawn('a'),
    };
    expect(await about(own, null)).toEqual(said);
    // Read by its card, for somebody whose own portals were not.
    expect(await about(null, own)).toEqual(said);
  });

  it('never shows the drawing of another cover', async () => {
    // The card can be a moment older than the person's own row.
    expect(
      await about(
        { coverImageUrl: '/new.webp', coverEngraving: null },
        { coverImageUrl: '/old.webp', coverEngraving: drawn('old') }
      )
    ).toMatchObject({ cover: '/new.webp', engraving: null });
  });

  it('are null for a portal with neither, and from an older worker', async () => {
    const none = { kicker: null, cover: null, engraving: null };
    expect(await about({ kicker: null, coverImageUrl: null }, {})).toEqual(
      none
    );
    expect(await about({}, null)).toEqual(none);
  });
});
