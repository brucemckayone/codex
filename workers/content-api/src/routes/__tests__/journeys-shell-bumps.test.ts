/**
 * Every studio write that changes a sales page's shell bumps the org's
 * journeys version (Codex-4mxee.10.18).
 *
 * `GET /api/journeys/pages/by-slug` is KV-cached under
 * `COLLECTION_ORG_JOURNEYS(orgId)` (`getCachedCoursePage`), so the shell is
 * only as fresh as these bumps: the page save (sections, design, SEO, title,
 * slug, publish and unpublish), the offer (the price), the sell films
 * (`filmsAttached`), and the cover and hero stills. The curriculum's bump is
 * `journeys-curriculum-cache.test.ts`; that a bump makes the next read miss
 * is `journeys-routes.test.ts`.
 *
 * SHAPE. As `journeys-curriculum-cache.test.ts`: `procedure()` and
 * `multipartProcedure()` are shimmed (the real policy phases need a Neon
 * membership lookup), the services and the bumps are stubbed, so the
 * assertion is which bump each route makes.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

interface ProcedureConfig {
  handler: (ctx: unknown) => Promise<unknown>;
}

interface ShimRequest {
  req: {
    param: () => Record<string, string>;
    query: () => Record<string, string>;
    method: string;
    json: () => Promise<unknown>;
  };
  get: (key: string) => unknown;
  json: (body: unknown, status?: number) => unknown;
}

const bumpOrgContentVersion = vi.hoisted(() => vi.fn());
const bumpOrgJourneysVersion = vi.hoisted(() => vi.fn());
vi.mock('@codex/worker-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/worker-utils')>();
  const shim = (config: ProcedureConfig) => async (c: ShimRequest) => {
    const hasBody = c.req.method === 'PUT' || c.req.method === 'PATCH';
    const ctx = {
      user: { id: 'user_1' },
      input: {
        params: c.req.param(),
        query: c.req.query(),
        body: hasBody ? await c.req.json() : undefined,
      },
      files: {
        cover: {
          buffer: new ArrayBuffer(1),
          name: 'c.webp',
          type: 'image/webp',
        },
        image: {
          buffer: new ArrayBuffer(1),
          name: 'h.webp',
          type: 'image/webp',
        },
        paper: {
          buffer: new ArrayBuffer(1),
          name: 'paper.png',
          type: 'image/png',
        },
        dark: {
          buffer: new ArrayBuffer(1),
          name: 'dark.png',
          type: 'image/png',
        },
      },
      services: c.get('__testServices'),
      organizationId: ORG_ID,
      organizationRole: 'owner',
      env: { CACHE_KV: {}, R2_PUBLIC_URL_BASE: 'http://cdn.test' },
      executionCtx: { waitUntil: () => {} },
      obs: undefined,
    };
    return c.json({ data: await config.handler(ctx) }, 200);
  };
  return {
    ...actual,
    bumpOrgContentVersion,
    bumpOrgJourneysVersion,
    procedure: shim,
    multipartProcedure: shim,
  };
});

// Below the mocks on purpose: biome's organizeImports never moves an import
// across a statement, so the real routes resolve the mocked modules.
import { ConflictError, InternalServiceError } from '@codex/service-errors';
import { Hono } from 'hono';
import journeys from '../journeys';

const ORG_ID = '32300000-0000-4000-8000-000000000002';
const PAGE_ID = '1a000000-0000-4000-8000-0000000000aa';
const COURSE_ID = '2c000000-0000-4000-8000-000000000001';
const STUDIO = `http://content-api.test/api/journeys/studio/journeys/${PAGE_ID}`;

function buildApp() {
  const services = {
    courseJourney: {
      saveJourneyPage: vi.fn().mockResolvedValue({ revision: 2 }),
      updateJourneyOffer: vi.fn().mockResolvedValue({ priceCents: 4900 }),
      updateJourneySellMedia: vi.fn().mockResolvedValue({}),
      getCourseStillImageKeys: vi.fn().mockResolvedValue({
        courseId: COURSE_ID,
        coverImageKey: 'courses/c/cover/old',
        coverEngraving: 'ink1-aaaaaaaa',
        heroImageKey: 'courses/c/hero/old',
      }),
      setCourseCoverImageKey: vi
        .fn()
        .mockResolvedValue({ droppedEngraving: null }),
      getCoverToDraw: vi.fn().mockResolvedValue({
        courseId: COURSE_ID,
        coverImageKey: 'courses/c/cover/old',
        coverEngraving: null,
      }),
      setCourseCoverEngraving: vi.fn().mockResolvedValue({ replaced: null }),
      coverEngravingUrls: vi.fn().mockReturnValue(null),
      setCourseHeroImageKey: vi.fn().mockResolvedValue(undefined),
      setJourneyFeatured: vi.fn().mockResolvedValue(undefined),
    },
    imageProcessing: {
      processCourseCover: vi
        .fn()
        .mockResolvedValue({ coverImageKey: 'courses/c/cover/new', url: 'u' }),
      processCourseHero: vi
        .fn()
        .mockResolvedValue({ heroImageKey: 'courses/c/hero/new', url: 'u' }),
      persistStillWithOrphanCleanup: vi.fn(
        async (_still: unknown, write: () => Promise<unknown>) => write()
      ),
      deleteDroppedStill: vi.fn().mockResolvedValue(undefined),
      dropCoverEngraving: vi.fn().mockResolvedValue(undefined),
      keepCoverEngraving: vi.fn(
        async (
          _cover: unknown,
          _inks: string,
          _files: unknown,
          write: (word: string) => Promise<unknown>
        ) => {
          await write('ink1-bbbbbbbb');
          return 'ink1-bbbbbbbb';
        }
      ),
    },
  };
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    c.set('__testServices', services);
    await next();
  });
  app.route('/api/journeys', journeys);
  return { app, services };
}

function send(
  app: Hono<{ Variables: Record<string, unknown> }>,
  method: string,
  path: string,
  body?: unknown
) {
  return app.request(`${STUDIO}${path}?organizationId=${ORG_ID}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Each write that changes the shell: its method, path and body. */
const SHELL_WRITES: Array<[string, string, string, unknown]> = [
  ['the page save', 'PUT', '', { id: PAGE_ID, sections: [] }],
  ['the offer', 'PATCH', '/offer', { priceCents: 4900 }],
  ['the sell films', 'PATCH', '/media', { introVideoMediaId: null }],
  ['a new cover', 'POST', '/cover', undefined],
  ['the cover removed', 'DELETE', '/cover', undefined],
  ["the cover's drawings", 'POST', '/cover/engraving', undefined],
  ['a new hero still', 'POST', '/hero-image', undefined],
  ['the hero still removed', 'DELETE', '/hero-image', undefined],
];

describe('the studio writes that change a sales page shell', () => {
  beforeEach(() => {
    bumpOrgContentVersion.mockReset();
    bumpOrgJourneysVersion.mockReset();
  });

  it.each(
    SHELL_WRITES
  )('%s bumps the org journeys version once', async (_name, method, path, body) => {
    const { app } = buildApp();
    const res = await send(app, method, path, body);

    expect(res.status).toBe(200);
    expect(bumpOrgJourneysVersion).toHaveBeenCalledTimes(1);
    expect(bumpOrgJourneysVersion.mock.calls[0]?.[2]).toBe(ORG_ID);
  });

  // The sell films: the write commits, then reads its row back. A read-back
  // that fails reports the write as failed after the ids changed, so the bump
  // runs on the rejection too (Codex-kk9nv.16).
  it('the sell films still bump when the write rejects, and keep its error', async () => {
    const { app, services } = buildApp();
    const failure = new InternalServiceError('read-back failed');
    services.courseJourney.updateJourneySellMedia.mockRejectedValueOnce(
      failure
    );
    let thrown: unknown;
    app.onError((error, c) => {
      thrown = error;
      return c.json({ error: 'failed' }, 500);
    });
    const res = await send(app, 'PATCH', '/media', { introVideoMediaId: null });

    expect(res.status).toBe(500);
    expect(thrown).toBe(failure);
    expect(bumpOrgJourneysVersion).toHaveBeenCalledTimes(1);
    expect(bumpOrgJourneysVersion.mock.calls[0]?.[2]).toBe(ORG_ID);
  });

  // A write can commit and still reject (a lost reply, a read-back that
  // fails), so each one bumps on its rejection too, keeping its error.
  it.each([
    [
      'the page save',
      'PUT',
      '',
      { id: PAGE_ID, sections: [] },
      'saveJourneyPage',
    ],
    [
      'the offer',
      'PATCH',
      '/offer',
      { priceCents: 4900 },
      'updateJourneyOffer',
    ],
    [
      'the featured flag',
      'PATCH',
      '/featured',
      { featured: true },
      'setJourneyFeatured',
    ],
    [
      'the cover removed',
      'DELETE',
      '/cover',
      undefined,
      'setCourseCoverImageKey',
    ],
    [
      'the hero still removed',
      'DELETE',
      '/hero-image',
      undefined,
      'setCourseHeroImageKey',
    ],
  ] as const)('%s still bumps when its write rejects', async (_name, method, path, body, write) => {
    const { app, services } = buildApp();
    const failure = new InternalServiceError('lost reply');
    services.courseJourney[write].mockRejectedValueOnce(failure);
    let thrown: unknown;
    app.onError((error, c) => {
      thrown = error;
      return c.json({ error: 'failed' }, 500);
    });
    const res = await send(app, method, path, body);

    expect(res.status).toBe(500);
    expect(thrown).toBe(failure);
    expect(bumpOrgJourneysVersion).toHaveBeenCalledTimes(1);
    expect(bumpOrgJourneysVersion.mock.calls[0]?.[2]).toBe(ORG_ID);
  });
});

describe("a cover's drawings, on the routes", () => {
  const OLD = {
    courseId: COURSE_ID,
    coverImageKey: 'courses/c/cover/old',
    word: 'ink1-aaaaaaaa',
  };

  it('are written under the stored cover, never under the key that was sent', async () => {
    const { app, services } = buildApp();
    const res = await app.request(
      `${STUDIO}/cover/engraving?organizationId=${ORG_ID}&inks=ink1&coverKey=courses/x/cover/theirs`,
      { method: 'POST' }
    );
    expect(res.status).toBe(200);
    expect(services.courseJourney.getCoverToDraw).toHaveBeenCalledWith(
      ORG_ID,
      PAGE_ID,
      'courses/x/cover/theirs'
    );
    const [cover, inks] =
      services.imageProcessing.keepCoverEngraving.mock.calls[0] ?? [];
    expect(cover).toMatchObject({ coverImageKey: 'courses/c/cover/old' });
    expect(inks).toBe('ink1');
    expect(services.courseJourney.setCourseCoverEngraving).toHaveBeenCalledWith(
      ORG_ID,
      PAGE_ID,
      { coverImageKey: 'courses/c/cover/old', word: 'ink1-bbbbbbbb' }
    );
  });

  it('keep nothing when the cover has changed since', async () => {
    const { app, services } = buildApp();
    services.courseJourney.getCoverToDraw.mockRejectedValueOnce(
      new ConflictError('The cover has changed')
    );
    app.onError((error, c) =>
      c.json(
        { error: error.message },
        (error as ConflictError).statusCode as 409
      )
    );
    const res = await send(app, 'POST', '/cover/engraving');
    expect(res.status).toBe(409);
    expect(services.imageProcessing.keepCoverEngraving).not.toHaveBeenCalled();
  });

  it.each([
    ['a new cover', 'POST'],
    ['no cover', 'DELETE'],
  ])('go when the portal gets %s', async (_name, method) => {
    const { app, services } = buildApp();
    services.courseJourney.setCourseCoverImageKey.mockResolvedValueOnce({
      droppedEngraving: OLD,
    });
    expect((await send(app, method, '/cover')).status).toBe(200);
    expect(services.imageProcessing.dropCoverEngraving.mock.calls).toEqual([
      [OLD],
    ]);
  });

  it.each([
    ['a new cover', 'POST'],
    ['no cover', 'DELETE'],
  ])('are put to the portal when the write of %s fails, for it may have landed', async (_name, method) => {
    const { app, services } = buildApp();
    services.courseJourney.setCourseCoverImageKey.mockRejectedValueOnce(
      new InternalServiceError('lost reply')
    );
    app.onError((_error, c) => c.json({ error: 'failed' }, 500));
    expect((await send(app, method, '/cover')).status).toBe(500);
    expect(services.imageProcessing.dropCoverEngraving.mock.calls).toEqual([
      [OLD],
    ]);
  });
});
