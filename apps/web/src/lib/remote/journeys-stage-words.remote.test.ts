// @vitest-environment node

/**
 * A stage's own words and picture through `saveCourseCurriculum`: what the
 * studio's editor sends is what the worker is asked to save.
 *
 * The command writes each stage out field by field, so one it does not name is
 * lost without a word: `about` was, while the worker kept, set and cleared it
 * correctly. Three answers have to survive the trip, and the first is the one
 * that loses somebody's writing if it does not: left out is "keep what the
 * stage has", null is "clear it", and words are the words.
 *
 * Each is read off the JSON the worker is sent, because "left out" is only
 * true there.
 */

import { STAGE_ABOUT_MAX_LENGTH } from '@codex/validation/pure';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const saveCurriculum = vi.hoisted(() => vi.fn());
const listContent = vi.hoisted(() => vi.fn());

vi.mock('$lib/server/api', () => ({
  createServerApi: vi.fn(() => ({
    org: {
      getPublicInfo: vi.fn(async () => ({
        id: '33333333-3333-4333-8333-333333333333',
      })),
    },
    access: { saveCourseCurriculum: saveCurriculum },
    content: { list: listContent },
  })),
}));

/** Each remote runs its handler on the parsed input, as SvelteKit does. */
vi.mock('$app/server', () => {
  const remote =
    (type: string) =>
    (...args: unknown[]) => {
      const fn = args[args.length - 1] as (input: unknown) => unknown;
      const schema = args.length > 1 ? args[0] : undefined;
      const wrapped = async (input: unknown) =>
        fn(
          schema
            ? (schema as { parse: (v: unknown) => unknown }).parse(input)
            : input
        );
      return Object.assign(wrapped, { __: { type } });
    };
  const url = 'http://of-blood-and-bones.lvh.me:3010/studio/journeys';
  return {
    command: vi.fn(remote('command')),
    form: vi.fn(remote('form')),
    query: vi.fn(remote('query')),
    getRequestEvent: vi.fn(() => ({
      platform: { env: {} },
      cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
      locals: {},
      url: new URL(url),
      request: new Request(url),
    })),
  };
});

const { listCurriculumContentOptions, saveCourseCurriculum } = await import(
  './journeys.remote'
);

const PAGE_ID = '11111111-1111-4111-8111-111111111111';
const STAGE_ID = '22222222-2222-4222-8222-222222222222';
const MEDIA_ID = '44444444-4444-4444-8444-444444444444';

const stage = {
  id: STAGE_ID,
  name: 'Arriving',
  gloss: null,
  practices: [],
};

/** Saves one stage and answers what the worker was sent for it. */
async function sent(fields: Record<string, unknown>) {
  await saveCourseCurriculum({
    pageId: PAGE_ID,
    stages: [{ ...stage, ...fields }],
  });
  expect(saveCurriculum).toHaveBeenCalledTimes(1);
  return JSON.parse(JSON.stringify(saveCurriculum.mock.calls[0]?.[2]))
    .stages[0];
}

beforeEach(() => {
  saveCurriculum.mockReset().mockResolvedValue({ courseId: 'c', stages: [] });
});

describe("a stage's words and picture, on their way to be saved", () => {
  it('says nothing about them when the editor did not', async () => {
    expect(await sent({})).toEqual(stage);
  });

  it('carries the words, trimmed, and the picture', async () => {
    expect(
      await sent({ about: '  Begin lying down.  ', mediaId: MEDIA_ID })
    ).toEqual({ ...stage, about: 'Begin lying down.', mediaId: MEDIA_ID });
  });

  it('clears each one when told to, and leaves the other alone', async () => {
    expect(await sent({ about: null })).toEqual({ ...stage, about: null });
    saveCurriculum.mockClear();
    expect(await sent({ mediaId: null })).toEqual({ ...stage, mediaId: null });
  });

  it('refuses words past the limit before the worker is asked', async () => {
    await expect(
      saveCourseCurriculum({
        pageId: PAGE_ID,
        stages: [{ ...stage, about: 'a'.repeat(STAGE_ABOUT_MAX_LENGTH + 1) }],
      })
    ).rejects.toThrow();
    expect(saveCurriculum).not.toHaveBeenCalled();
  });
});

describe('a piece that can still be added', () => {
  it('says whether adding it and saving would take it out of the library', async () => {
    const open = {
      contentType: 'video',
      status: 'published',
      courseOnly: false,
      isPurchasable: false,
      isTierGated: false,
      isFollowerGated: false,
      isTeamOnly: false,
    };
    listContent.mockResolvedValue({
      items: [
        { ...open, id: 'free', title: 'Free' },
        { ...open, id: 'draft', title: 'Draft', status: 'draft' },
        { ...open, id: 'sold', title: 'Sold', isPurchasable: true },
        { ...open, id: 'inside', title: 'Inside', courseOnly: true },
      ],
    });
    const options = await listCurriculumContentOptions({});
    expect(
      options.map((option) => [
        option.contentId,
        (option as { leavesLibrary?: boolean }).leavesLibrary,
      ])
    ).toEqual([
      ['free', true],
      ['draft', false],
      ['sold', false],
      ['inside', false],
    ]);
  });
});
