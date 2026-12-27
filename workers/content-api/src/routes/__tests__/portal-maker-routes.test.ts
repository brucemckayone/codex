/**
 * The portal maker's routes: who may ask, what of the request reaches the
 * service, and what comes back.
 *
 * The real `procedure()` and `multipartProcedure()` run. The two memberships
 * stand in the test KV, where the check reads them first; the maker's service
 * and the image service are spies.
 */
import {
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { ConflictError, PreconditionFailedError } from '@codex/service-errors';
import type { PortalDoc } from '@codex/shared-types';
import { membershipCacheKey } from '@codex/worker-utils';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const spies = vi.hoisted(() => ({
  maker: {} as Record<string, ReturnType<typeof vi.fn>>,
  images: {} as Record<string, ReturnType<typeof vi.fn>>,
}));
vi.mock('@codex/access', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codex/access')>()),
  PortalMakerService: vi.fn(() => spies.maker),
}));
vi.mock('@codex/image-processing', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codex/image-processing')>()),
  ImageProcessingService: vi.fn(() => spies.images),
}));

// Below the mocks on purpose: the registry must resolve the mocked classes.
import portalMaker from '../portal-maker';

// This file's own: the limiter counts by person over every file of the run.
const ME = '7a1d0f2e-3b4c-4d5e-8f60-0000000000a1';
const SPACE = '3c111111-1111-4111-8111-1111111111a1';
/** Another space, that the same person belongs to and doesn't manage. */
const NOT_MINE = '3c111111-1111-4111-8111-1111111111a2';
const PORTAL = '2c000000-0000-4000-8000-0000000000a1';
const STAGE = '2c000000-0000-4000-8000-0000000000a2';
const PICTURES = 'https://pictures.test';

const doc: PortalDoc = {
  title: 'Bone deep ',
  line: '',
  forYou: '',
  after: [],
  needs: '',
  guide: { name: '', role: '', words: '', picture: null },
  voices: [],
  faq: [],
  off: [],
  page: null,
  choices: {},
  cover: null,
  firstPicture: null,
  film: null,
  searchWords: { title: '', line: '' },
  stages: [],
  price: { once: null, monthly: null, yearly: null, memberships: [] },
  payWords: { ways: {}, best: null, note: '' },
  ours: [],
  oldWords: [],
};

const web = vi.fn(async () => ({ success: true }));

beforeEach(async () => {
  for (const name of [
    'list',
    'earnings',
    'pieces',
    'make',
    'open',
    'save',
    'discard',
    'moveTo',
    'sale',
    'onFront',
    'remove',
    'people',
    'spotFor',
    'kept',
    'coverToDraw',
    'drawn',
  ])
    spies.maker[name] = vi.fn(async () => ({ from: name }));
  for (const name of [
    'processCourseCover',
    'processPortalPicture',
    'processPageImage',
    'hasStill',
    'keepCoverEngraving',
  ])
    spies.images[name] = vi.fn();
  web.mockClear();
  for (const [space, role] of [
    [SPACE, 'admin'],
    [NOT_MINE, 'creator'],
  ] as const)
    await env.CACHE_KV?.put(
      membershipCacheKey(space, ME),
      JSON.stringify({
        role,
        status: 'active',
        joinedAt: new Date(0).toISOString(),
      })
    );
});

async function send(
  method: string,
  path: string,
  { body, signedIn = true }: { body?: unknown; signedIn?: boolean } = {}
) {
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    if (signedIn) {
      c.set('user', { id: ME, email: 'maker@test.test', role: 'creator' });
      c.set('session', { id: 'sess_maker', userId: ME });
    }
    await next();
  });
  app.route('/api/studio/portals', portalMaker);
  const ec = createExecutionContext();
  const isForm = body instanceof FormData;
  const res = await app.fetch(
    new Request(`http://content-api.test/api/studio/portals${path}`, {
      method,
      headers:
        body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    }),
    {
      ...env,
      ENVIRONMENT: 'development',
      R2_PUBLIC_URL_BASE: PICTURES,
      RATE_LIMIT_WEB: { limit: web },
    },
    ec
  );
  await waitOnExecutionContext(ec);
  return res;
}

const jpeg = () =>
  new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'a.jpg', {
    type: 'image/jpeg',
  });
const png = () =>
  new File(
    [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    'a.png',
    { type: 'image/png' }
  );
const form = (files: Record<string, File>) => {
  const data = new FormData();
  for (const [name, file] of Object.entries(files)) data.append(name, file);
  return data;
};

const draft = { rev: 3, doc, changes: 2 };
const COVER = `courses/${PORTAL}/cover/9x6-0f0f0f0f`;

/** Every route: how it is asked, and what the service is given. */
const ROUTES: [
  name: string,
  method: string,
  path: string,
  query: string,
  body: () => unknown,
  given: unknown[],
  status: number,
][] = [
  [
    'list',
    'GET',
    '',
    '&page=2&limit=10',
    () => undefined,
    [SPACE, expect.objectContaining({ page: 2, limit: 10 }), PICTURES],
    200,
  ],
  [
    'earnings',
    'GET',
    '/earnings',
    '&period=90d',
    () => undefined,
    [SPACE, '90d'],
    200,
  ],
  [
    'pieces',
    'GET',
    '/pieces',
    '&q=salt&kind=audio&unused=true',
    () => undefined,
    [
      SPACE,
      expect.objectContaining({
        q: 'salt',
        kind: 'audio',
        unused: true,
        page: 1,
        limit: 24,
      }),
      PICTURES,
    ],
    200,
  ],
  [
    'make',
    'POST',
    '',
    '',
    () => ({ title: ' Bone ' }),
    [SPACE, ME, { title: 'Bone' }],
    201,
  ],
  [
    'open',
    'GET',
    `/${PORTAL}`,
    '',
    () => undefined,
    [SPACE, PORTAL, PICTURES],
    200,
  ],
  [
    'save',
    'PUT',
    `/${PORTAL}/draft`,
    '',
    () => draft,
    [SPACE, PORTAL, ME, draft],
    200,
  ],
  [
    'discard',
    'DELETE',
    `/${PORTAL}/draft`,
    '&rev=4',
    () => undefined,
    [SPACE, PORTAL, ME, 4, PICTURES],
    200,
  ],
  [
    'moveTo',
    'PUT',
    `/${PORTAL}/address`,
    '',
    () => ({ slug: 'bone-deep' }),
    [SPACE, PORTAL, ME, 'bone-deep'],
    200,
  ],
  [
    'sale',
    'PUT',
    `/${PORTAL}/sale`,
    '',
    () => ({ on: false }),
    [SPACE, PORTAL, false],
    200,
  ],
  [
    'onFront',
    'PUT',
    `/${PORTAL}/front`,
    '',
    () => ({ on: true }),
    [SPACE, PORTAL, true],
    200,
  ],
  ['remove', 'DELETE', `/${PORTAL}`, '', () => undefined, [SPACE, PORTAL], 204],
  [
    'people',
    'GET',
    `/${PORTAL}/people`,
    '',
    () => undefined,
    [SPACE, PORTAL, '30d'],
    200,
  ],
  [
    'spotFor',
    'POST',
    `/${PORTAL}/pictures`,
    '&for=cover',
    () => form({ picture: jpeg() }),
    [SPACE, PORTAL, expect.objectContaining({ for: 'cover' })],
    201,
  ],
  [
    'coverToDraw',
    'POST',
    `/${PORTAL}/drawings`,
    `&key=${COVER}&inks=ink1`,
    () => form({ paper: png(), dark: png() }),
    [SPACE, PORTAL, COVER],
    201,
  ],
];

describe.each(
  ROUTES
)('%s', (name, method, path, query, body, given, status) => {
  const ask = (space: string, signedIn = true) =>
    send(method, `${path}?organizationId=${space}${query}`, {
      body: body(),
      signedIn,
    });
  const untouched = () => {
    for (const spy of [
      ...Object.values(spies.maker),
      ...Object.values(spies.images),
    ])
      expect(spy).not.toHaveBeenCalled();
  };

  it('is asked of the space of the session, by who is signed in', async () => {
    spies.maker.list?.mockResolvedValue({ items: [], total: 0 });
    spies.maker.pieces?.mockResolvedValue({ items: [], total: 0 });
    spies.images.hasStill?.mockResolvedValue(true);
    spies.images.processCourseCover?.mockResolvedValue({});
    const res = await ask(SPACE);
    expect(res.status).toBe(status);
    expect(spies.maker[name]?.mock.calls).toEqual([given]);
  });

  it('is for the space’s managers alone', async () => {
    expect((await ask(SPACE, false)).status).toBe(401);
    expect((await ask(NOT_MINE)).status).toBe(403);
    untouched();
  });
});

const at = (path: string, query = '') =>
  `${path}?organizationId=${SPACE}${query}`;

it('lists answer in the envelope of a list', async () => {
  spies.maker.list?.mockResolvedValue({ items: [{ id: PORTAL }], total: 21 });
  expect(await (await send('GET', at('', '&limit=10'))).json()).toEqual({
    items: [{ id: PORTAL }],
    pagination: { page: 1, limit: 10, total: 21, totalPages: 3 },
  });
});

it('a save is counted by its own limit, and nothing else is', async () => {
  await send('PUT', at(`/${PORTAL}/draft`), { body: draft });
  expect(web).toHaveBeenCalledTimes(1);
  await send('GET', at(`/${PORTAL}`));
  expect(web).toHaveBeenCalledTimes(1);
  // Bound here, not only in this test: a limit without one lets everything by.
  expect(env.RATE_LIMIT_WEB).toBeDefined();
});

it('a save that comes too late says who was first, and when', async () => {
  const newer = { rev: 5, by: 'Somebody', at: '2026-12-26T10:00:00.000Z' };
  spies.maker.save?.mockRejectedValue(
    new PreconditionFailedError('This portal was changed somewhere else', newer)
  );
  const res = await send('PUT', at(`/${PORTAL}/draft`), { body: draft });
  expect(res.status).toBe(412);
  expect(await res.json()).toMatchObject({ error: { details: newer } });
});

it('nothing that isn’t a document reaches the draft', async () => {
  for (const body of [
    { ...draft, doc: { ...doc, extra: 1 } },
    { ...draft, rev: -1 },
    { doc },
  ]) {
    const res = await send('PUT', at(`/${PORTAL}/draft`), { body });
    expect(res.status).toBe(400);
  }
  expect(spies.maker.save).not.toHaveBeenCalled();
});

it('an address that can’t be one says what is wrong, where the web looks for it', async () => {
  const res = await send('PUT', at(`/${PORTAL}/address`), {
    body: { slug: 'Salt!' },
  });
  expect(res.status).toBe(400);
  // `kept`, in the web's `portal-maker/space.ts`, reads this very place.
  expect(await res.json()).toMatchObject({
    error: {
      details: {
        details: [
          {
            path: 'body.slug',
            message: 'Use small letters, numbers and single hyphens',
          },
        ],
      },
    },
  });
});

it('an address that is taken says whose it is, and cards are asked for again', async () => {
  const version = () =>
    env.CACHE_KV?.get(`cache:version:org:${SPACE}:journeys`);
  const before = await version();
  spies.maker.moveTo?.mockRejectedValue(
    new ConflictError('“Salt” has this address already')
  );
  const res = await send('PUT', at(`/${PORTAL}/address`), {
    body: { slug: 'salt' },
  });
  expect(res.status).toBe(409);
  expect(await res.json()).toMatchObject({
    error: { message: '“Salt” has this address already' },
  });
  expect(await version()).not.toBe(before);
});

describe('what is done at once', () => {
  const versions = async () => ({
    portals: await env.CACHE_KV?.get(`cache:version:org:${SPACE}:journeys`),
    content: await env.CACHE_KV?.get(`cache:version:org:${SPACE}:content`),
  });

  it.each([
    ['sale', 'PUT', `/${PORTAL}/sale`, { on: true }],
    ['onFront', 'PUT', `/${PORTAL}/front`, { on: true }],
    ['remove', 'DELETE', `/${PORTAL}`, undefined],
  ])('%s has every list asked for again, on a failure too', async (name, method, path, body) => {
    for (const fails of [false, true]) {
      if (fails)
        spies.maker[name]?.mockRejectedValue(new ConflictError('Not so'));
      const before = await versions();
      const res = await send(method, at(path), { body });
      expect(res.status).toBe(fails ? 409 : method === 'DELETE' ? 204 : 200);
      const after = await versions();
      expect(after.portals).not.toBe(before.portals);
      // The pieces of a deleted one are open to others again.
      if (name === 'remove') expect(after.content).not.toBe(before.content);
      else expect(after.content).toBe(before.content);
    }
  });

  it('a switch says which way', async () => {
    for (const body of [{}, { on: 'yes' }, { on: true, off: false }]) {
      const res = await send('PUT', at(`/${PORTAL}/sale`), { body });
      expect(res.status).toBe(400);
    }
    expect(spies.maker.sale).not.toHaveBeenCalled();
  });

  it('a delete that is refused says who has it', async () => {
    const use = {
      inside: { bought: 2, given: 0, monthly: 1, members: 0 },
      payers: { monthly: 1, yearly: 0 },
      checkout: false,
    };
    spies.maker.remove?.mockRejectedValue(new ConflictError('In use', use));
    const res = await send('DELETE', at(`/${PORTAL}`));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: { details: use } });
  });
});

describe('a picture', () => {
  const upload = (query: string, files = { picture: jpeg() }) =>
    send('POST', at(`/${PORTAL}/pictures`, query), { body: form(files) });
  const spot = (owner: unknown = null) => {
    const found = { courseId: PORTAL, pageId: STAGE, owner };
    spies.maker.spotFor?.mockResolvedValue(found);
    return found;
  };

  it('is stored as its own page stores one, then told to the service', async () => {
    spot();
    spies.images.processCourseCover?.mockResolvedValue({
      coverImageKey: COVER,
      url: 'c',
    });
    const res = await upload('&for=cover');
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ data: { from: 'kept' } });
    expect(spies.images.processCourseCover).toHaveBeenCalledWith(
      PORTAL,
      expect.any(File)
    );
    expect(spies.maker.kept).toHaveBeenCalledWith(
      expect.objectContaining({ for: 'cover' }),
      { key: COVER, url: 'c' }
    );

    const owner = {
      imageType: 'stage_picture',
      entityType: 'course_stage',
      entityId: STAGE,
    };
    spot(owner);
    spies.images.processPortalPicture?.mockResolvedValue({
      key: 's',
      url: 's',
    });
    expect((await upload(`&for=stage&stageId=${STAGE}`)).status).toBe(201);
    expect(spies.images.processPortalPicture).toHaveBeenCalledWith(
      owner,
      expect.any(File)
    );

    spot();
    const image = { key: 'p', url: 'p', width: 4, height: 3 };
    spies.images.processPageImage?.mockResolvedValue(image);
    expect((await upload('&for=choice')).status).toBe(201);
    // Under the page's id, and not the course's.
    expect(spies.images.processPageImage?.mock.calls[0]?.[0]).toBe(STAGE);
    expect(spies.maker.kept?.mock.calls.at(-1)?.[1]).toEqual(image);
  });

  it('is not stored when there is no such portal here', async () => {
    const { NotFoundError } = await import('@codex/service-errors');
    spies.maker.spotFor?.mockRejectedValue(
      new NotFoundError('Portal not found')
    );
    expect((await upload('&for=cover')).status).toBe(404);
    expect(spies.images.processCourseCover).not.toHaveBeenCalled();
  });

  it('is refused when it isn’t one', async () => {
    const words = new File(['<svg onload="x"/>'], 'a.jpg', {
      type: 'image/jpeg',
    });
    expect((await upload('&for=cover', { picture: words })).status).toBe(400);
    expect((await upload('&for=stage')).status).toBe(400);
    expect(spies.maker.spotFor).not.toHaveBeenCalled();
  });
});

describe('a cover’s drawings', () => {
  const upload = () =>
    send('POST', at(`/${PORTAL}/drawings`, `&key=${COVER}&inks=ink1`), {
      body: form({ paper: png(), dark: png() }),
    });
  const cover = {
    courseId: PORTAL,
    coverImageKey: COVER,
    coverEngraving: null,
  };

  it('are kept beside the cover, and named for the draft', async () => {
    spies.maker.coverToDraw?.mockResolvedValue(cover);
    spies.images.hasStill?.mockResolvedValue(true);
    spies.images.keepCoverEngraving?.mockResolvedValue('ink1-0f0f0f0f');
    const res = await upload();
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ data: { drawn: 'ink1-0f0f0f0f' } });
    const [of, inks, files, write] =
      spies.images.keepCoverEngraving?.mock.calls[0] ?? [];
    expect([of, inks]).toEqual([cover, 'ink1']);
    expect(files).toEqual({ paper: expect.any(File), dark: expect.any(File) });
    // The last pair stays: the draft may still name it, and the live card.
    expect(await write('ink1-0f0f0f0f')).toEqual({ replaced: null });
    expect(spies.maker.drawn).toHaveBeenCalledWith(COVER, 'ink1-0f0f0f0f');
  });

  it('are not kept for a cover whose files are gone', async () => {
    spies.maker.coverToDraw?.mockResolvedValue(cover);
    spies.images.hasStill?.mockResolvedValue(false);
    expect((await upload()).status).toBe(404);
    expect(spies.images.keepCoverEngraving).not.toHaveBeenCalled();
  });
});
