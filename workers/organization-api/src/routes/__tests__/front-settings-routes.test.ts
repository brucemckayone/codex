/**
 * The Front's settings routes (Codex-4mxee.12.3, D2 decisions 1 and 2).
 *
 * - `PUT /settings/branding` takes `front`, the org's part, by its own rules,
 *   and refuses a `front` that names a picture or a poster: only their
 *   uploads write those.
 * - `POST /settings/branding/front-picture`: who may set it (the org's owners
 *   and admins, as every brand write), a raster picture only (an SVG never
 *   reaches the processor), and the order: files, then the row, then the
 *   replaced picture's files.
 * - `DELETE /settings/branding/front-picture`.
 * - `POST /settings/branding/front-poster?colours=`: three files and the
 *   colours they were drawn in.
 *
 * SHAPE, as intro-film-routes.test.ts: the real `procedure()`, policy and
 * multipart plumbing run, the caller's membership is a warm KV entry, and the
 * settings service is a spy, so no Neon call fires. The image processor is
 * the REAL one (Photon in workerd), writing to an in-memory assets bucket
 * (the pool's isolated R2 storage cannot be read back across a request), so
 * what lands in R2 is what the assertions read.
 */

import {
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const settingsSpies = {
  getBranding: vi.fn(),
  updateBranding: vi.fn(),
  setFrontPicture: vi.fn(),
  clearFrontPicture: vi.fn(),
  setFrontPoster: vi.fn(),
};

vi.mock('@codex/platform-settings', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@codex/platform-settings')>();
  return { ...actual, PlatformSettingsFacade: vi.fn(() => settingsSpies) };
});

// A membership missing from KV would fall through to this stub: "not a
// member", never a role this file did not set.
vi.mock('@codex/database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/database')>();
  return {
    ...actual,
    createDbClient: vi.fn(() => ({
      query: {
        organizationMemberships: { findFirst: vi.fn(async () => undefined) },
        organizations: { findFirst: vi.fn(async () => undefined) },
      },
    })),
  };
});

// The kept Front's purge, the last step of every brand write's invalidation.
const purgeOrgFront = vi.hoisted(() => vi.fn());
vi.mock('@codex/worker-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/worker-utils')>();
  return { ...actual, purgeOrgFront };
});

// Imported AFTER the mocks so the real registry resolves the mocked classes.
import { membershipCacheKey } from '@codex/worker-utils';
import settings from '../settings';

const ORG_ID = '6e555555-5555-4555-8555-555555555555';
const CALLER = {
  id: 'frontcaller01',
  email: 'caller@test.com',
  role: 'creator',
  name: 'Caller',
  emailVerified: true,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
};
const OLD_KEY = `front/${ORG_ID}/pictures/8a777777-7777-4777-8777-777777777777`;
const BRANDING = { primaryColorHex: '#E11D48', front: null };

const testEnv = {
  ...env,
  ENVIRONMENT: 'test',
  R2_PUBLIC_URL_BASE: 'http://localhost:4100',
  DB_METHOD: 'LOCAL_PROXY',
  DATABASE_URL_LOCAL_PROXY: 'postgres://unused:unused@127.0.0.1:1/unused',
} as unknown as typeof env;

function makeKv() {
  const store = new Map<string, string>();
  return {
    get: vi.fn(async (key: string, type?: string) => {
      const raw = store.get(key);
      if (raw === undefined) return null;
      return type === 'json' ? JSON.parse(raw) : raw;
    }),
    put: vi.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    delete: vi.fn(async (key: string) => {
      store.delete(key);
    }),
    list: vi.fn(async () => ({ keys: [], list_complete: true })),
    store,
  };
}

let n = 0;
/** The cache of the last request, as that request left it. */
let kept: ReturnType<typeof makeKv>;

/** A request to the settings routes as a caller of `role` (null: signed out). */
async function as(
  role: string | null,
  method: string,
  path: string,
  body?: BodyInit
): Promise<Response> {
  const kv = makeKv();
  kept = kv;
  // Its own rate-limit bucket per request: `singleWorker` shares one
  // limiter, and `procedure()` counts the user, so each request is a caller
  // of its own (the file's requests outrun the strict 20 a minute).
  const caller = { ...CALLER, id: `${CALLER.id}${n++}` };
  if (role) {
    kv.store.set(
      membershipCacheKey(ORG_ID, caller.id),
      JSON.stringify({ role, status: 'active', joinedAt: '2026-01-01' })
    );
  }
  const app = new Hono<{ Variables: Record<string, unknown> }>();
  app.use('*', async (c, next) => {
    if (role) {
      c.set('user', caller);
      c.set('session', { id: `sess_${caller.id}`, userId: caller.id });
    }
    await next();
  });
  app.route('/api/organizations/:id/settings', settings);
  const ec = createExecutionContext();
  const res = await app.fetch(
    new Request(
      `http://organization-api.test/api/organizations/${ORG_ID}/settings${path}`,
      {
        method,
        body,
        headers:
          typeof body === 'string'
            ? { 'content-type': 'application/json' }
            : undefined,
      }
    ),
    {
      ...testEnv,
      CACHE_KV: kv,
      ASSETS_BUCKET: memoryBucket,
    } as unknown as typeof env,
    ec
  );
  await waitOnExecutionContext(ec);
  return res;
}

/** Real files: the upload reads each header, and Photon decodes each. */
const bytesOf = (b64: string) =>
  Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
const PNG = bytesOf(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
);

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (CRC_TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
/** A grey PNG of exactly `w` by `h`, so the poster's size checks can pass. */
async function pngOf(w: number, h: number): Promise<Uint8Array<ArrayBuffer>> {
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, w);
  v.setUint32(4, h);
  ihdr.set([8, 0, 0, 0, 0], 8); // 8-bit greyscale
  const rows = new Uint8Array((w + 1) * h).fill(128);
  for (let y = 0; y < h; y++) rows[y * (w + 1)] = 0; // filter: none
  const deflated = new Uint8Array(
    await new Response(
      new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))
    ).arrayBuffer()
  );
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflated),
    chunk('IEND', new Uint8Array()),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function pictureForm(
  bytes: Uint8Array<ArrayBuffer> = PNG,
  type = 'image/png'
): FormData {
  const form = new FormData();
  form.append('picture', new File([bytes], 'picture', { type }));
  return form;
}

const POSTER = { wide: [720, 450], tall: [195, 422], share: [1200, 630] };
async function posterForm({
  skip,
  wrong,
}: {
  skip?: string;
  wrong?: string;
} = {}): Promise<FormData> {
  const form = new FormData();
  for (const [shape, [w, h]] of Object.entries(POSTER)) {
    if (shape === skip) continue;
    const bytes = await pngOf(
      shape === wrong ? (w ?? 1) + 1 : (w ?? 1),
      h ?? 1
    );
    form.append(
      shape,
      new File([bytes], `${shape}.png`, { type: 'image/png' })
    );
  }
  return form;
}

/** The assets bucket as R2Service uses it: put, get, head, delete, list. */
type Stored = {
  httpMetadata?: { contentType?: string; cacheControl?: string };
};
const objects = new Map<string, Stored>();
const memoryBucket = {
  async put(key: string, _body: unknown, options?: Stored) {
    objects.set(key, { httpMetadata: options?.httpMetadata });
    return { key };
  },
  async get(key: string) {
    return objects.get(key) ?? null;
  },
  async head(key: string) {
    return objects.get(key) ?? null;
  },
  async delete(keys: string | string[]) {
    for (const key of Array.isArray(keys) ? keys : [keys]) objects.delete(key);
  },
  async list({ prefix = '' }: { prefix?: string } = {}) {
    return {
      objects: [...objects.keys()]
        .filter((key) => key.startsWith(prefix))
        .map((key) => ({ key })),
      truncated: false,
    };
  },
};
const bucket = () => memoryBucket;
const keysUnder = async (prefix: string) =>
  (await bucket().list({ prefix })).objects.map((o) => o.key).sort();
const PICTURES = `front/${ORG_ID}/pictures/`;
const FILES = ['lg.webp', 'md.webp', 'share.jpg', 'sm.webp', 'xl.webp'];

async function plantOld(): Promise<void> {
  for (const f of FILES) await bucket().put(`${OLD_KEY}/${f}`, 'old');
}

beforeEach(() => {
  vi.clearAllMocks();
  objects.clear();
  settingsSpies.getBranding.mockResolvedValue(BRANDING);
  settingsSpies.updateBranding.mockResolvedValue(BRANDING);
  settingsSpies.setFrontPicture.mockResolvedValue({
    branding: BRANDING,
    replaced: undefined,
  });
  settingsSpies.clearFrontPicture.mockResolvedValue({
    branding: BRANDING,
    replaced: { key: OLD_KEY, w: 10, h: 10 },
  });
  settingsSpies.setFrontPoster.mockResolvedValue(BRANDING);
});

describe('PUT /branding: the space’s look', () => {
  const portals = `cache:version:org:${ORG_ID}:journeys`;
  const save = (body: object) =>
    as('owner', 'PUT', '/branding', JSON.stringify(body));

  it('clears what was kept of its portals, which was made for the other page', async () => {
    expect((await save({ look: 'drawn' })).status).toBe(200);
    expect([...kept.store.keys()]).toContain(portals);
  });

  it('leaves them alone for a save that says nothing of the look', async () => {
    expect((await save({ primaryColorHex: '#112233' })).status).toBe(200);
    expect([...kept.store.keys()]).toContain(`cache:version:${ORG_ID}`);
    expect([...kept.store.keys()]).not.toContain(portals);
  });
});

describe('PUT /branding: the org part of the Front', () => {
  it('saves a valid front', async () => {
    const front = JSON.stringify({ look: 'letter', say: "Don't wait" });
    const res = await as(
      'owner',
      'PUT',
      '/branding',
      JSON.stringify({ front })
    );
    expect(res.status).toBe(200);
    expect(settingsSpies.updateBranding).toHaveBeenCalledWith(
      expect.objectContaining({ front })
    );
  });

  it.each([
    ['a look that is not one of the three', { look: 'old' }],
    [
      'a picture the org did not upload',
      { picture: { key: OLD_KEY, w: 1, h: 1 } },
    ],
    ['a poster', { poster: { colours: 'abcdef0123456789' } }],
    ['markup in the headline', { say: '<script>x</script>' }],
  ])('refuses %s before the service is asked', async (_why, value) => {
    const res = await as(
      'owner',
      'PUT',
      '/branding',
      JSON.stringify({ front: JSON.stringify(value) })
    );
    expect(res.status).toBe(400);
    expect(settingsSpies.updateBranding).not.toHaveBeenCalled();
  });
});

describe('POST /branding/front-picture', () => {
  it.each([
    'owner',
    'admin',
  ])('an %s sets the picture: five files, then the row', async (role) => {
    const res = await as(
      role,
      'POST',
      '/branding/front-picture',
      pictureForm()
    );
    expect(res.status).toBe(200);
    const [call] = settingsSpies.setFrontPicture.mock.calls;
    const picture = call?.[0] as { key: string; w: number; h: number };
    expect(picture.key).toMatch(new RegExp(`^${PICTURES}[0-9a-f-]{36}$`));
    expect({ w: picture.w, h: picture.h }).toEqual({ w: 1, h: 1 });
    expect(await keysUnder(picture.key)).toEqual(
      FILES.map((f) => `${picture.key}/${f}`)
    );
    const share = await bucket().get(`${picture.key}/share.jpg`);
    expect(share?.httpMetadata?.contentType).toBe('image/jpeg');
    expect(share?.httpMetadata?.cacheControl).toContain('immutable');
  });

  it.each([
    'creator',
    'member',
    'subscriber',
  ])('a %s is refused before anything is stored', async (role) => {
    const res = await as(
      role,
      'POST',
      '/branding/front-picture',
      pictureForm()
    );
    expect(res.status).toBe(403);
    expect(await keysUnder(PICTURES)).toEqual([]);
    expect(settingsSpies.setFrontPicture).not.toHaveBeenCalled();
  });

  it('someone signed out is refused before anything is stored', async () => {
    const res = await as(
      null,
      'POST',
      '/branding/front-picture',
      pictureForm()
    );
    expect(res.status).toBe(401);
    expect(await keysUnder(PICTURES)).toEqual([]);
  });

  it('refuses an SVG, and stores nothing', async () => {
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    );
    const res = await as(
      'owner',
      'POST',
      '/branding/front-picture',
      pictureForm(svg, 'image/svg+xml')
    );
    expect(res.status).toBe(400);
    expect(await keysUnder(PICTURES)).toEqual([]);
    expect(settingsSpies.setFrontPicture).not.toHaveBeenCalled();
  });

  it('refuses SVG markup labelled as a PNG, and stores nothing', async () => {
    const svg = new TextEncoder().encode('<svg onload="alert(1)"></svg>');
    const res = await as(
      'owner',
      'POST',
      '/branding/front-picture',
      pictureForm(svg, 'image/png')
    );
    expect(res.status).toBe(400);
    expect(await keysUnder(PICTURES)).toEqual([]);
  });

  it('deletes the replaced picture once the row names the new one', async () => {
    await plantOld();
    settingsSpies.setFrontPicture.mockResolvedValue({
      branding: BRANDING,
      replaced: { key: OLD_KEY, w: 10, h: 10 },
    });
    const res = await as(
      'owner',
      'POST',
      '/branding/front-picture',
      pictureForm()
    );
    expect(res.status).toBe(200);
    expect(await keysUnder(OLD_KEY)).toEqual([]);
    const fresh = (
      settingsSpies.setFrontPicture.mock.calls[0]?.[0] as {
        key: string;
      }
    ).key;
    expect(await keysUnder(fresh)).toHaveLength(5);
  });

  it('deletes the new files, and keeps the old, when the row write fails', async () => {
    await plantOld();
    settingsSpies.setFrontPicture.mockRejectedValue(new Error('db down'));
    const res = await as(
      'owner',
      'POST',
      '/branding/front-picture',
      pictureForm()
    );
    expect(res.status).toBe(500);
    expect(await keysUnder(PICTURES)).toEqual(
      FILES.map((f) => `${OLD_KEY}/${f}`)
    );
  });
});

describe('a Front picture save that fails may have landed', () => {
  it('keeps the new files when the row names them after all', async () => {
    settingsSpies.setFrontPicture.mockRejectedValue(new Error('lost reply'));
    settingsSpies.getBranding.mockImplementation(async () => {
      const call = settingsSpies.setFrontPicture.mock.calls[0]?.[0] as {
        key: string;
        w: number;
        h: number;
      };
      return { ...BRANDING, front: JSON.stringify({ picture: call }) };
    });
    const res = await as(
      'owner',
      'POST',
      '/branding/front-picture',
      pictureForm()
    );
    expect(res.status).toBe(500);
    const fresh = (
      settingsSpies.setFrontPicture.mock.calls[0]?.[0] as { key: string }
    ).key;
    expect(await keysUnder(fresh)).toHaveLength(5);
  });

  it('keeps the new files when the row cannot be read either', async () => {
    settingsSpies.setFrontPicture.mockRejectedValue(new Error('lost reply'));
    settingsSpies.getBranding.mockRejectedValue(new Error('db down'));
    const res = await as(
      'owner',
      'POST',
      '/branding/front-picture',
      pictureForm()
    );
    expect(res.status).toBe(500);
    expect(await keysUnder(PICTURES)).toHaveLength(5);
  });

  it.each([
    ['the picture', 'setFrontPicture', 'POST', '/branding/front-picture'],
    ['its removal', 'clearFrontPicture', 'DELETE', '/branding/front-picture'],
    [
      'the poster',
      'setFrontPoster',
      'POST',
      '/branding/front-poster?colours=abcdef0123456789',
    ],
  ] as const)('%s still purges the Front when its write rejects', async (_name, write, method, path) => {
    settingsSpies[write].mockRejectedValue(new Error('lost reply'));
    const body =
      write === 'setFrontPoster'
        ? await posterForm()
        : write === 'setFrontPicture'
          ? pictureForm()
          : undefined;
    const res = await as('owner', method, path, body);
    expect(res.status).toBe(500);
    expect(purgeOrgFront).toHaveBeenCalledTimes(1);
    expect(purgeOrgFront.mock.calls[0]?.[1]).toBe(ORG_ID);
  });
});

describe('DELETE /branding/front-picture', () => {
  it('clears the row, then deletes the picture it named', async () => {
    await plantOld();
    const res = await as('admin', 'DELETE', '/branding/front-picture');
    expect(res.status).toBe(200);
    expect(settingsSpies.clearFrontPicture).toHaveBeenCalled();
    expect(await keysUnder(OLD_KEY)).toEqual([]);
  });

  it('a member is refused, and nothing is deleted', async () => {
    await plantOld();
    const res = await as('member', 'DELETE', '/branding/front-picture');
    expect(res.status).toBe(403);
    expect(settingsSpies.clearFrontPicture).not.toHaveBeenCalled();
    expect(await keysUnder(OLD_KEY)).toHaveLength(5);
  });
});

describe('POST /branding/front-poster', () => {
  const COLOURS = 'abcdef0123456789';
  const path = `/branding/front-poster?colours=${COLOURS}`;
  const POSTERS = `front/${ORG_ID}/posters/`;

  it('stores each shape at its size under the colours, then notes them', async () => {
    const res = await as('owner', 'POST', path, await posterForm());
    expect(res.status).toBe(200);
    expect(await keysUnder(POSTERS)).toEqual(
      ['share.jpg', 'tall.webp', 'wide.webp'].map(
        (f) => `${POSTERS}${COLOURS}/${f}`
      )
    );
    expect(settingsSpies.setFrontPoster).toHaveBeenCalledWith({
      colours: COLOURS,
    });
  });

  it('refuses a shape that is not its size, and stores nothing', async () => {
    const res = await as(
      'owner',
      'POST',
      path,
      await posterForm({ wrong: 'tall' })
    );
    expect(res.status).toBe(400);
    expect(await keysUnder(POSTERS)).toEqual([]);
    expect(settingsSpies.setFrontPoster).not.toHaveBeenCalled();
  });

  it('refuses colours that are not the web’s hash', async () => {
    const res = await as(
      'owner',
      'POST',
      '/branding/front-poster?colours=../../logo',
      await posterForm()
    );
    expect(res.status).toBe(400);
    expect(await keysUnder(POSTERS)).toEqual([]);
  });

  it('refuses a poster missing a shape', async () => {
    const res = await as(
      'owner',
      'POST',
      path,
      await posterForm({ skip: 'tall' })
    );
    expect(res.status).toBe(400);
    expect(await keysUnder(POSTERS)).toEqual([]);
  });

  it('a creator is refused', async () => {
    const res = await as('creator', 'POST', path, await posterForm());
    expect(res.status).toBe(403);
    expect(await keysUnder(POSTERS)).toEqual([]);
  });
});
