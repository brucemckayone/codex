// @vitest-environment node

/**
 * Library remote functions.
 *
 * The library read forwards the worker's filters (Codex-rpitg): the web's
 * query takes the worker's own names and values (`listUserLibrarySchema`) and
 * sends each one that is set. It used to send only page, limit and sort, and
 * its sort values were ones the worker refuses.
 *
 * The API client is mocked; `$app/server` runs each remote's schema, as kit
 * does, so a filter the schema refuses or strips fails here.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  access: { getUserLibrary: vi.fn() },
}));
const locals = vi.hoisted(() => ({
  user: { id: 'user-1' } as { id: string } | null,
}));

vi.mock('$lib/server/api', () => ({
  createServerApi: vi.fn(() => api),
  serverApiUrl: vi.fn(() => ''),
}));

vi.mock('$lib/observability', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

// The global `$app/server` mock is one-arg; these remotes are (schema, fn).
// Kit's remote-module check wants every export tagged with `__`.
type Schema = { parse: (value: unknown) => unknown };
const makeRemote = (type: string, args: unknown[]) => {
  const fn = args[args.length - 1] as (arg: unknown) => unknown;
  const schema = args.length > 1 ? (args[0] as Schema) : undefined;
  return Object.assign(
    (arg?: unknown) => fn(schema ? schema.parse(arg) : arg),
    { __: { type, id: '', name: '' } }
  );
};
vi.mock('$app/server', () => ({
  command: vi.fn((...args: unknown[]) => makeRemote('command', args)),
  form: vi.fn((...args: unknown[]) => makeRemote('form', args)),
  query: Object.assign(
    vi.fn((...args: unknown[]) => makeRemote('query', args)),
    {
      batch: vi.fn((...args: unknown[]) => makeRemote('query_batch', args)),
    }
  ),
  getRequestEvent: vi.fn(() => ({
    platform: { env: {} },
    cookies: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
    locals,
  })),
}));

type Remote = (arg?: unknown) => Promise<unknown>;
const remotes = (await import('./library.remote')) as unknown as Record<
  string,
  Remote
>;

const ORG_A = '11111111-1111-4111-8111-111111111111';

/** The query string of the Nth `getUserLibrary` call, as entries. */
function sentParams(call = 0): Record<string, string> | undefined {
  const params = api.access.getUserLibrary.mock.calls[call]?.[0] as
    | URLSearchParams
    | undefined;
  return params ? Object.fromEntries(params) : undefined;
}

beforeEach(() => {
  vi.clearAllMocks();
  locals.user = { id: 'user-1' };
  api.access.getUserLibrary.mockResolvedValue({
    items: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
  });
});

it('exports every library remote', () => {
  for (const name of [
    'getUserLibrary',
    'getStreamingUrl',
    'refreshStreamingUrl',
    'getPlaybackProgress',
    'savePlaybackProgress',
    'getPlaybackProgressBatch',
    'getContinueWatching',
  ]) {
    expect(remotes[name], name).toBeTypeOf('function');
  }
});

describe('getUserLibrary forwards the worker filters (Codex-rpitg)', () => {
  it('sends each filter that is set, by the worker name', async () => {
    await remotes.getUserLibrary({
      page: 2,
      limit: 50,
      organizationId: ORG_A,
      filter: 'in_progress',
      sortBy: 'duration',
      contentType: 'audio',
      accessType: 'subscription',
      search: 'breath',
    });

    expect(sentParams()).toEqual({
      page: '2',
      limit: '50',
      organizationId: ORG_A,
      filter: 'in_progress',
      sortBy: 'duration',
      contentType: 'audio',
      accessType: 'subscription',
      search: 'breath',
    });
  });

  it.each([
    ['filter', 'completed'],
    ['filter', 'not_started'],
    ['sortBy', 'recent'],
    ['sortBy', 'title'],
    ['contentType', 'written'],
    ['accessType', 'followers'],
  ])('takes the worker value %s=%s', async (key, value) => {
    await remotes.getUserLibrary({ [key]: value });

    expect(sentParams()).toEqual({ [key]: value });
  });

  it('refuses a value the worker would refuse', async () => {
    expect(() => remotes.getUserLibrary({ sortBy: 'lastPlayed' })).toThrow();
    expect(() => remotes.getUserLibrary({ organizationId: 'org-a' })).toThrow();
    expect(api.access.getUserLibrary).not.toHaveBeenCalled();
  });

  it("keeps today's full-library page read to page and limit", async () => {
    await remotes.getUserLibrary({ page: 1, limit: 100 });

    expect(sentParams()).toEqual({ page: '1', limit: '100' });
  });

  it('sends no query string when nothing is set, and no blank search', async () => {
    await remotes.getUserLibrary(undefined);
    await remotes.getUserLibrary({ search: '   ' });

    expect(api.access.getUserLibrary.mock.calls[0]?.[0]).toBeUndefined();
    expect(api.access.getUserLibrary.mock.calls[1]?.[0]).toBeUndefined();
  });

  it('answers a guest with an empty library, without a worker read', async () => {
    locals.user = null;

    await expect(remotes.getUserLibrary({ limit: 10 })).resolves.toEqual({
      items: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
    });
    expect(api.access.getUserLibrary).not.toHaveBeenCalled();
  });
});

const ORG_B = '22222222-2222-4222-8222-222222222222';

/** A library row in `organizationId`, played to `positionSeconds` at `updatedAt`. */
function libraryRow(
  id: string,
  organizationId: string,
  updatedAt: string,
  { positionSeconds = 60, completed = false } = {}
) {
  return {
    content: {
      id,
      slug: id,
      title: id,
      description: '',
      thumbnailUrl: null,
      contentType: 'video',
      durationSeconds: 600,
      organizationId,
      organizationSlug: organizationId === ORG_A ? 'org-a' : 'org-b',
    },
    accessType: 'purchased',
    purchase: null,
    progress: {
      positionSeconds,
      durationSeconds: 600,
      completed,
      percentComplete: Math.round((positionSeconds / 600) * 100),
      updatedAt,
    },
    journeys: [],
  };
}

describe('getContinueWatching on an org site reads only that org (Codex-obf77)', () => {
  it("asks for this org's pieces under way, a pool of 100", async () => {
    await remotes.getContinueWatching({ organizationId: ORG_A });

    expect(sentParams()).toEqual({
      organizationId: ORG_A,
      filter: 'in_progress',
      limit: '100',
    });
  });

  it("the platform's read: every org's pieces under way, a pool of 100", async () => {
    await remotes.getContinueWatching(undefined);

    expect(sentParams()).toEqual({ filter: 'in_progress', limit: '100' });
  });

  it('a person with progress in two orgs sees only this org on its site', async () => {
    const library = [
      libraryRow('b-latest', ORG_B, '2026-12-10T12:00:00.000Z'),
      libraryRow('a-older', ORG_A, '2026-12-08T12:00:00.000Z'),
      libraryRow('a-recent', ORG_A, '2026-12-09T12:00:00.000Z'),
      libraryRow('a-finished', ORG_A, '2026-12-10T09:00:00.000Z', {
        positionSeconds: 600,
        completed: true,
      }),
    ];
    // A stand-in worker that scopes by org as the real one does.
    api.access.getUserLibrary.mockImplementation(
      async (params?: URLSearchParams) => {
        const org = params?.get('organizationId');
        const items = library.filter(
          (row) => !org || row.content.organizationId === org
        );
        return {
          items,
          pagination: { page: 1, limit: 100, total: items.length },
        };
      }
    );

    const onOrgA = (await remotes.getContinueWatching({
      organizationId: ORG_A,
    })) as Array<{ id: string }>;
    const onPlatform = (await remotes.getContinueWatching(undefined)) as Array<{
      id: string;
    }>;

    expect(onOrgA.map((item) => item.id)).toEqual(['a-recent', 'a-older']);
    expect(onPlatform.map((item) => item.id)).toEqual([
      'b-latest',
      'a-recent',
      'a-older',
    ]);
  });

  it('refuses an org id that is not a uuid', () => {
    expect(() =>
      remotes.getContinueWatching({ organizationId: 'org-a' })
    ).toThrow();
  });
});
