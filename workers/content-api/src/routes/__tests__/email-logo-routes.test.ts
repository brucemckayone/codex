/**
 * A space's logo as its emails show it: the route, the row and the real
 * Photon, in the Worker's own runtime.
 */
import {
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { createDbClient, eq, inArray, schema } from '@codex/database';
import { emailLogoKey, emailLogoPath } from '@codex/validation';
import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import publicRoutes from '../public';

const HOUR = 'public, max-age=3600, must-revalidate';

// ── A bucket in memory ──────────────────────────────────────────────────────
interface Stored {
  bytes: Uint8Array<ArrayBuffer>;
  etag: string;
  customMetadata?: Record<string, string>;
}
const objects = new Map<string, Stored>();
let writes: string[] = [];
let etags = 0;
let beforeKept: (() => Promise<void>) | null = null;
const bytesOf = async (body: BodyInit) =>
  new Uint8Array(await new Response(body).arrayBuffer());
const bucket = {
  async put(key: string, body: BodyInit, options?: Partial<Stored>) {
    await beforeKept?.();
    objects.set(key, {
      bytes: await bytesOf(body),
      etag: `etag-${etags++}`,
      customMetadata: options?.customMetadata,
    });
    writes.push(key);
    return { key };
  },
  async get(key: string) {
    const found = objects.get(key);
    if (!found) return null;
    const { body } = new Response(found.bytes);
    return {
      ...found,
      body,
      arrayBuffer: async () => found.bytes.slice().buffer,
    };
  },
  head: async (key: string) => objects.get(key) ?? null,
  async delete(keys: string | string[]) {
    for (const key of [keys].flat()) objects.delete(key);
  },
};

// ── Pictures ────────────────────────────────────────────────────────────────
function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  let c = 0xffffffff;
  for (const byte of out.subarray(4, 8 + data.length)) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  view.setUint32(8 + data.length, (c ^ 0xffffffff) >>> 0);
  return out;
}
/** A red PNG of this size: whole, or with its pixels cut short. */
async function png(w: number, h: number, whole = true) {
  const head = new Uint8Array(13);
  new DataView(head.buffer).setUint32(0, w);
  new DataView(head.buffer).setUint32(4, h);
  head.set([8, 6, 0, 0, 0], 8);
  const rows = new Uint8Array((w * 4 + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      rows.set([168, 13, 20, 255], y * (w * 4 + 1) + 1 + x * 4);
  const packed = await bytesOf(
    new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))
  );
  return bytesOf(
    new Blob([
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', head),
      chunk('IDAT', whole ? packed : packed.slice(0, 20)),
      ...(whole ? [chunk('IEND', new Uint8Array())] : []),
    ])
  );
}
const SVG = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><circle r="4"/></svg>'
);
/** 200 by 200, red. */
const WEBP =
  'data:image/webp;base64,UklGRqgAAABXRUJQVlA4TJwAAAAvx8AxEM1VICICHogEAAAAAIABYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHkgAQAAAAAA5x8AAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAA4IEEAAAAAACcfyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABA5If/w//h//B/+D/8H/4P/4f/Aw0=';
/** A PNG's own size. */
async function read(bytes: Uint8Array) {
  expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

// ── The rows ────────────────────────────────────────────────────────────────
const db = createDbClient(env);
const uuid = () => crypto.randomUUID();
const space = uuid();
const goneSpace = uuid();
const bareSpace = uuid();
const ALL = [space, goneSpace, bareSpace];
const PATH = `logos/${space}/logo.png`;

async function save(organizationId: string, logoR2Path: string | null) {
  await db
    .insert(schema.brandingSettings)
    .values({ organizationId, logoR2Path })
    .onConflictDoUpdate({
      target: schema.brandingSettings.organizationId,
      set: { logoR2Path },
    });
}
const upload = (key: string, bytes: Uint8Array<ArrayBuffer>) =>
  objects.set(key, { bytes, etag: `etag-${etags++}` });

async function send(path: string): Promise<Response> {
  const app = new Hono();
  app.route('/api/content/public', publicRoutes);
  const ec = createExecutionContext();
  const res = await app.fetch(
    new Request(`http://content-api.test${path}`),
    {
      ...env,
      ENVIRONMENT: 'test',
      ASSETS_BUCKET: bucket,
      R2_PUBLIC_URL_BASE: 'https://cdn.test.invalid',
    } as unknown as typeof env,
    ec
  );
  await waitOnExecutionContext(ec);
  return res;
}
const ask = (id = space) =>
  send(
    emailLogoPath(id, { r2Path: 'logo.png', savedAt: new Date() }) ?? 'none'
  );
async function answered(res: Response) {
  expect(res.status).toBe(200);
  return read(new Uint8Array(await res.arrayBuffer()));
}

beforeAll(async () => {
  await db.insert(schema.organizations).values(
    ALL.map((id) => ({
      id,
      name: `Logo ${id}`,
      slug: `logo-${id}`,
      deletedAt: id === goneSpace ? new Date() : null,
    }))
  );
  await db
    .insert(schema.platformSettings)
    .values(ALL.map((organizationId) => ({ organizationId })));
  await save(goneSpace, PATH);
  await save(bareSpace, null);
});
beforeEach(async () => {
  objects.clear();
  writes = [];
  beforeKept = null;
  await save(space, PATH);
});
afterAll(async () => {
  await db
    .delete(schema.organizations)
    .where(inArray(schema.organizations.id, ALL));
});

describe('a logo in an email', () => {
  it('is a small PNG of the PNG that was saved, kept for an hour', async () => {
    upload(PATH, await png(1279, 1230));
    const res = await ask();
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('cache-control')).toBe(HOUR);
    expect(await answered(res)).toEqual({ width: 187, height: 180 });
  });

  it('is a PNG of a WebP too', async () => {
    upload(PATH, await bytesOf(await (await fetch(WEBP)).blob()));
    expect(await answered(await ask())).toEqual({ width: 180, height: 180 });
  });

  it('is never wider than its box: a wide one stands between clear rows', async () => {
    upload(PATH, await png(1200, 100));
    expect(await answered(await ask())).toEqual({ width: 570, height: 180 });
  });

  it('is never enlarged', async () => {
    upload(PATH, await png(40, 40));
    expect(await answered(await ask())).toEqual({ width: 40, height: 40 });
  });

  it.each([
    ['an SVG', `logos/${space}/logo.svg`, () => SVG],
    ['an SVG called .png', PATH, () => SVG],
    ['a broken file', PATH, () => png(300, 300, false)],
    ['an empty file', PATH, () => new Uint8Array()],
  ])('is not found for %s, and the next is answered', async (_what, key, bytes) => {
    await save(space, key);
    upload(key, new Uint8Array(await bytes()));
    const res = await ask();
    expect(res.status).toBe(404);
    expect(writes).toEqual([]);
    // Photon stops for good when it is given an SVG: this one must still work.
    await save(space, PATH);
    upload(PATH, await png(300, 300));
    expect((await ask()).status).toBe(200);
  });

  it('is not found with no logo, no file, no space, or one that is gone', async () => {
    upload(PATH, await png(300, 300));
    for (const id of [bareSpace, goneSpace, uuid()]) {
      expect((await ask(id)).status).toBe(404);
    }
    objects.clear();
    expect((await ask()).status).toBe(404);
  });

  it('is made once, and again for a new logo at the same key', async () => {
    upload(PATH, await png(300, 300));
    await ask();
    await ask();
    expect(writes).toEqual([emailLogoKey(space)]);
    upload(PATH, await png(300, 150));
    expect(await answered(await ask())).toEqual({ width: 300, height: 150 });
    expect(writes).toHaveLength(2);
  });

  it('is not left behind when the logo is taken away meanwhile', async () => {
    upload(PATH, await png(300, 300));
    beforeKept = () => save(space, null);
    expect((await ask()).status).toBe(200);
    expect(objects.has(emailLogoKey(space))).toBe(false);
  });

  it('takes no address but a space and a version', async () => {
    for (const path of [
      'x/a.png',
      `${space}/a.svg`,
      `${space}/..%2Flogo.png`,
    ]) {
      const res = await send(`/api/content/public/email-logo/${path}`);
      expect(res.status, path).toBe(400);
    }
    const [row] = await db
      .select({ path: schema.brandingSettings.logoR2Path })
      .from(schema.brandingSettings)
      .where(eq(schema.brandingSettings.organizationId, space));
    expect(row?.path).toBe(PATH);
  });
});
