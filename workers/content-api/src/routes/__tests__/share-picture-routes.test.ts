/**
 * `GET /api/content/public/share/:kind/:id/:name.jpg`: the picture of a shared
 * link, for anybody (shapes.md, section 9).
 *
 * Over the test env's own database and the real picture maker (Photon in
 * workerd), so what is public is decided by real rows and a WebP really
 * becomes a JPEG. The bucket is in memory, so that writes can be counted and
 * made to fail.
 */

import {
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from 'cloudflare:test';
import {
  closeDbPool,
  createDbClient,
  eq,
  inArray,
  schema,
} from '@codex/database';
import { ImageProcessingService } from '@codex/image-processing';
import { sharePicturePath } from '@codex/validation';
import { Hono } from 'hono';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import journeys from '../journeys';
import publicRoutes from '../public';

const CDN = 'https://cdn.test.invalid';
const YEAR = 'public, max-age=31536000, immutable';
const HOUR = 'public, max-age=3600, must-revalidate';

// ── A bucket in memory ──────────────────────────────────────────────────────
interface Stored {
  bytes: Uint8Array<ArrayBuffer>;
  etag: string;
  customMetadata?: Record<string, string>;
  httpMetadata?: { contentType?: string; cacheControl?: string };
}
const objects = new Map<string, Stored>();
let writes: string[] = [];
let etags = 0;
/** What a write of a share picture does first; null: nothing. */
let beforeShareIsKept: (() => Promise<void>) | null = null;
const bytesOf = async (body: BodyInit) =>
  new Uint8Array(await new Response(body).arrayBuffer());
const bucket = {
  async put(
    key: string,
    body: BodyInit,
    options?: Pick<Stored, 'customMetadata' | 'httpMetadata'>
  ) {
    const bytes = await bytesOf(body);
    if (key.endsWith('/share.jpg')) await beforeShareIsKept?.();
    objects.set(key, { bytes, etag: `etag-${etags++}`, ...options });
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
  async head(key: string) {
    return objects.get(key) ?? null;
  },
  async delete(keys: string | string[]) {
    for (const key of [keys].flat()) objects.delete(key);
  },
};

// ── Pictures ────────────────────────────────────────────────────────────────
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  let c = 0xffffffff;
  for (const b of out.subarray(4, 8 + data.length))
    c = (CRC[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  view.setUint32(8 + data.length, (c ^ 0xffffffff) >>> 0);
  return out;
}
/** A grey PNG of exactly this size, as somebody uploads one. */
async function picture(w: number, h: number, grey = 128): Promise<File> {
  const head = new Uint8Array(13);
  new DataView(head.buffer).setUint32(0, w);
  new DataView(head.buffer).setUint32(4, h);
  head.set([8, 0, 0, 0, 0], 8);
  const rows = new Uint8Array((w + 1) * h).fill(grey);
  for (let y = 0; y < h; y++) rows[y * (w + 1)] = 0;
  const packed = await bytesOf(
    new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))
  );
  return new File(
    [
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', head),
      chunk('IDAT', packed),
      chunk('IEND', new Uint8Array()),
    ],
    'picture.png',
    { type: 'image/png' }
  );
}
/** The size a JPEG's own header gives; null for what is no JPEG. */
function jpegSize(bytes: Uint8Array): [number, number] | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  for (let at = 2; at + 9 < bytes.length; ) {
    const marker = view.getUint16(at);
    if (marker >= 0xffc0 && marker <= 0xffc2) {
      return [view.getUint16(at + 7), view.getUint16(at + 5)];
    }
    at += 2 + view.getUint16(at + 2);
  }
  return null;
}

// ── The rows ────────────────────────────────────────────────────────────────
const db = createDbClient(env);
const images = new ImageProcessingService({
  db,
  environment: 'test',
  // As the storage client asks a bucket: the file's own fields, by name.
  r2Service: {
    ...bucket,
    put: (
      key: string,
      body: BodyInit,
      customMetadata?: Stored['customMetadata'],
      httpMetadata?: Stored['httpMetadata']
    ) => bucket.put(key, body, { customMetadata, httpMetadata }),
  } as never,
  r2PublicUrlBase: CDN,
});
const uuid = () => crypto.randomUUID();
const user = `test-share-${uuid()}`;
const org = uuid();
const goneOrg = uuid();
const film = uuid();
const piece = {
  published: uuid(),
  small: uuid(),
  inPortalOnly: uuid(),
  frame: uuid(),
  bare: uuid(),
  elsewhere: uuid(),
  draft: uuid(),
  deleted: uuid(),
  goneSpace: uuid(),
};
const portal = { published: uuid(), pageDraft: uuid(), draft: uuid() };
const topic = { listed: uuid(), onlyInPortal: uuid(), empty: uuid() };
const FRAME = `${user}/media-thumbnails/${film}`;

/** Each thing's folder, once its picture is stored. */
const folders: Record<string, string> = {};
const urlOf = (folder: string) => `${CDN}/${folder}/lg.webp`;

async function send(path: string): Promise<Response> {
  const app = new Hono();
  app.route('/api/content/public', publicRoutes);
  app.route('/api/journeys', journeys);
  const ec = createExecutionContext();
  const res = await app.fetch(
    new Request(`http://content-api.test${path}`),
    {
      ...env,
      ENVIRONMENT: 'test',
      ASSETS_BUCKET: bucket,
      R2_PUBLIC_URL_BASE: CDN,
    } as unknown as typeof env,
    ec
  );
  await waitOnExecutionContext(ec);
  return res;
}
const ask = (kind: 'piece' | 'portal' | 'topic', id: string, folder?: string) =>
  send(sharePicturePath(kind, id, folder ?? folders[id] ?? ''));
const shareOf = (id: string) => `${folders[id]}/share.jpg`;

beforeAll(async () => {
  await db.insert(schema.users).values({
    id: user,
    name: 'Share test',
    email: `${user}@test.invalid`,
  });
  await db.insert(schema.organizations).values([
    { id: org, name: 'Share test', slug: `share-${org}` },
    {
      id: goneOrg,
      name: 'Share test, gone',
      slug: `share-${goneOrg}`,
      deletedAt: new Date(),
    },
  ]);
  await db.insert(schema.mediaItems).values({
    id: film,
    creatorId: user,
    title: 'A film',
    mediaType: 'video',
    status: 'uploading',
    r2Key: `${user}/originals/${film}/film.mp4`,
    thumbnailKey: `${FRAME}/lg.webp`,
  });
  // Every picture is made as an upload makes it: four real WebP files.
  const wide = await picture(1600, 900);
  const small = await picture(640, 480);
  const cover = async (id: string, file = wide) => {
    folders[id] = (await images.processCourseCover(id, file)).coverImageKey;
    return folders[id];
  };
  for (const id of Object.values(piece)) {
    await cover(id, id === piece.small ? small : wide);
  }
  folders[piece.frame] = FRAME;
  for (const size of ['sm', 'md', 'lg']) {
    const stored = objects.get(`${folders[piece.small]}/${size}.webp`);
    if (stored) objects.set(`${FRAME}/${size}.webp`, stored);
  }
  const row = (id: string, more: object = {}) => ({
    id,
    creatorId: user,
    organizationId: org,
    title: 'A piece',
    slug: `piece-${id}`,
    contentType: 'written' as const,
    status: 'published',
    publishedAt: new Date(),
    thumbnailUrl: urlOf(folders[id] ?? ''),
    ...more,
  });
  await db.insert(schema.content).values([
    row(piece.published),
    row(piece.small),
    row(piece.inPortalOnly, { courseOnly: true }),
    row(piece.frame, {
      contentType: 'video',
      mediaItemId: film,
      thumbnailUrl: null,
    }),
    row(piece.bare, { thumbnailUrl: null }),
    row(piece.elsewhere, {
      thumbnailUrl: 'https://pictures.elsewhere.invalid/a/lg.webp',
    }),
    row(piece.draft, { status: 'draft' }),
    row(piece.deleted, { deletedAt: new Date() }),
    row(piece.goneSpace, { organizationId: goneOrg }),
  ]);
  await db.insert(schema.courses).values(
    await Promise.all(
      Object.entries(portal).map(async ([name, id]) => ({
        id,
        organizationId: org,
        creatorId: user,
        slug: `portal-${name}-${id}`,
        title: 'A portal',
        status: name === 'draft' ? 'draft' : 'published',
        coverImageKey: await cover(id),
      }))
    )
  );
  await db.insert(schema.landingPages).values(
    Object.entries(portal).map(([name, id]) => ({
      organizationId: org,
      creatorId: user,
      pageType: 'course',
      slug: `page-${name}-${id}`,
      title: 'A portal',
      status: name === 'pageDraft' ? 'draft' : 'published',
      subjectType: 'course',
      subjectId: id,
    }))
  );
  await db.insert(schema.categories).values(
    await Promise.all(
      Object.entries(topic).map(async ([name, id]) => ({
        id,
        organizationId: org,
        creatorId: user,
        name: `Topic ${name}`,
        slug: `topic-${name}-${id}`,
        coverImageKey: await cover(id),
      }))
    )
  );
  await db.insert(schema.contentCategories).values([
    { categoryId: topic.listed, contentId: piece.published },
    { categoryId: topic.onlyInPortal, contentId: piece.inPortalOnly },
  ]);
}, 120_000);

afterEach(() => {
  writes = [];
  beforeShareIsKept = null;
});

afterAll(async () => {
  await db
    .delete(schema.landingPages)
    .where(eq(schema.landingPages.organizationId, org));
  await db.delete(schema.courses).where(eq(schema.courses.organizationId, org));
  await db
    .delete(schema.categories)
    .where(eq(schema.categories.organizationId, org));
  await db.delete(schema.content).where(eq(schema.content.creatorId, user));
  await db.delete(schema.mediaItems).where(eq(schema.mediaItems.id, film));
  await db
    .delete(schema.organizations)
    .where(inArray(schema.organizations.id, [org, goneOrg]));
  await db.delete(schema.users).where(eq(schema.users.id, user));
  await closeDbPool();
});

describe('the picture of a shared link', () => {
  it.each([
    ['a piece', 'piece', piece.published],
    ['a piece that is only in a portal', 'piece', piece.inPortalOnly],
    ['a portal', 'portal', portal.published],
    ['a topic', 'topic', topic.listed],
  ] as const)('%s: a JPEG 1200 wide, to keep for a year', async (_, kind, id) => {
    const res = await ask(kind, id);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/jpeg');
    expect(res.headers.get('Cache-Control')).toBe(YEAR);
    expect(jpegSize(await bytesOf(res.body as BodyInit))).toEqual([1200, 675]);
  });

  it('is never made larger than the picture', async () => {
    const res = await ask('piece', piece.small);
    expect(jpegSize(await bytesOf(res.body as BodyInit))).toEqual([640, 480]);
  });

  it('is made once: the second to ask is given the same file', async () => {
    objects.delete(shareOf(piece.published));
    const first = await bytesOf((await ask('piece', piece.published)).body!);
    expect(writes).toEqual([shareOf(piece.published)]);
    const again = await ask('piece', piece.published);
    expect(await bytesOf(again.body!)).toEqual(first);
    expect(again.headers.get('Cache-Control')).toBe(YEAR);
    expect(writes).toHaveLength(1);
  });

  it('asked for by two at once, both are given it and one good file is left', async () => {
    objects.delete(shareOf(portal.published));
    const both = await Promise.all([
      ask('portal', portal.published),
      ask('portal', portal.published),
    ]);
    expect(both.map((res) => res.status)).toEqual([200, 200]);
    const [one, two] = await Promise.all(both.map((res) => bytesOf(res.body!)));
    expect(one).toEqual(two);
    expect(objects.get(shareOf(portal.published))?.bytes).toEqual(one);
  });

  it.each([
    ['a draft', 'piece', piece.draft],
    ['a deleted piece', 'piece', piece.deleted],
    ['a piece of a deleted space', 'piece', piece.goneSpace],
    ['a piece with no picture', 'piece', piece.bare],
    ['a piece whose picture is not ours', 'piece', piece.elsewhere],
    ['a portal that is a draft', 'portal', portal.draft],
    ['a portal whose page is a draft', 'portal', portal.pageDraft],
    ['a topic with nothing in it', 'topic', topic.empty],
    ['a topic only of pieces in portals', 'topic', topic.onlyInPortal],
    ['a piece asked for as a portal', 'portal', piece.published],
    ['nothing at all', 'piece', uuid()],
  ] as const)('%s: a 404 that nobody is told to keep, and nothing is made', async (_, kind, id) => {
    const res = await ask(kind, id, folders[id] ?? folders[piece.published]);
    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBeNull();
    expect(writes).toEqual([]);
  });

  it('an old address is a 404, never the new picture', async () => {
    const old = `courses/x/cover/1600x900-0a1b2c3d`;
    expect((await ask('piece', piece.published, old)).status).toBe(404);
  });

  it.each([
    `/api/content/public/share/user/${piece.published}/picture.jpg`,
    '/api/content/public/share/piece/not-an-id/picture.jpg',
    `/api/content/public/share/piece/${piece.published}/lg.jpg`,
    `/api/content/public/share/piece/${piece.published}/picture.webp`,
  ])('%s is no address of one', async (path) => {
    expect((await send(path)).status).toBe(400);
  });
});

describe('the answers a page is drawn from say the address', () => {
  /** What the answer says, and what stands at it. */
  async function said(path: string, find: (body: never) => unknown) {
    const answer = await send(path);
    expect(answer.status).toBe(200);
    const at = find((await answer.json()) as never);
    return { at, status: at ? (await send(String(at))).status : null };
  }
  const bySlug = (id: string) =>
    said(
      `/api/content/public?orgId=${org}&slug=piece-${id}`,
      (body: { items: { sharePath: unknown }[] }) => body.items[0]?.sharePath
    );
  const portalPage = (name: string, id: string) =>
    said(
      `/api/journeys/pages/by-slug?organizationId=${org}&slug=page-${name}-${id}`,
      (body: { data: { course: { sharePath: unknown } } | null }) =>
        body.data?.course.sharePath
    );

  it('a piece, by its slug', async () => {
    const { at, status } = await bySlug(piece.inPortalOnly);
    expect(at).toBe(
      sharePicturePath(
        'piece',
        piece.inPortalOnly,
        folders[piece.inPortalOnly] as string
      )
    );
    expect(status).toBe(200);
  });

  it('a piece shown by a frame of its film', async () => {
    const { at, status } = await bySlug(piece.frame);
    expect(at).toBe(
      `/api/content/public/share/piece/${piece.frame}/picture.jpg`
    );
    expect(status).toBe(200);
  });

  it.each([
    ['no picture', piece.bare],
    ['a picture that is not ours', piece.elsewhere],
  ])('null for a piece with %s', async (_, id) => {
    expect((await bySlug(id)).at).toBeNull();
  });

  it('a list of pieces says none', async () => {
    const res = await send(`/api/content/public?orgId=${org}`);
    expect(await res.text()).not.toContain('sharePath');
  });

  it('a portal, by its page', async () => {
    const { status } = await portalPage('published', portal.published);
    expect(status).toBe(200);
  });

  it('a topic', async () => {
    const { status } = await said(
      `/api/content/public/categories?orgId=${org}`,
      (body: { data: { id: string; sharePath: unknown }[] }) =>
        body.data.find(({ id }) => id === topic.listed)?.sharePath
    );
    expect(status).toBe(200);
  });
});

describe('a frame of the film, whose address does not say which it is', () => {
  it('is kept for an hour, and made again when the film gives another', async () => {
    objects.delete(`${FRAME}/share.jpg`);
    const first = await ask('piece', piece.frame);
    expect(first.status).toBe(200);
    expect(first.headers.get('Cache-Control')).toBe(HOUR);
    const before = await bytesOf(first.body!);
    expect(jpegSize(before)).toEqual([640, 480]);
    await ask('piece', piece.frame);
    expect(writes).toEqual([`${FRAME}/share.jpg`]);

    const wide = objects.get(`${folders[piece.published]}/lg.webp`);
    if (wide) objects.set(`${FRAME}/lg.webp`, wide);
    const after = await bytesOf((await ask('piece', piece.frame)).body!);
    expect(jpegSize(after)).toEqual([800, 450]);
    expect(writes).toHaveLength(2);
  });
});

describe('when something goes wrong', () => {
  it('one that cannot be kept is still sent', async () => {
    objects.delete(shareOf(piece.published));
    beforeShareIsKept = () =>
      Promise.reject(Object.assign(new Error('full'), { status: 400 }));
    const res = await ask('piece', piece.published);
    expect(res.status).toBe(200);
    expect(jpegSize(await bytesOf(res.body!))).toEqual([1200, 675]);
    expect(objects.has(shareOf(piece.published))).toBe(false);
  });

  it('one that cannot be made is an error that nobody is told to keep', async () => {
    const xl = `${folders[topic.listed]}/xl.webp`;
    const whole = objects.get(xl) as Stored;
    objects.delete(shareOf(topic.listed));
    objects.set(xl, { ...whole, bytes: new Uint8Array([1, 2, 3]) });
    const res = await ask('topic', topic.listed);
    expect(res.status).toBe(500);
    expect(res.headers.get('Cache-Control')).toBeNull();
    expect(objects.has(shareOf(topic.listed))).toBe(false);
    objects.set(xl, whole);
  });

  it('a picture changed while it is being made leaves no file behind', async () => {
    const old = folders[piece.published] as string;
    objects.delete(`${old}/share.jpg`);
    const next = (
      await images.processCourseCover(
        piece.published,
        await picture(1000, 1000)
      )
    ).coverImageKey;
    beforeShareIsKept = async () => {
      beforeShareIsKept = null;
      await db
        .update(schema.content)
        .set({ thumbnailUrl: urlOf(next) })
        .where(eq(schema.content.id, piece.published));
    };
    // Whoever asked had the right address when they asked.
    expect((await ask('piece', piece.published, old)).status).toBe(200);
    expect(objects.has(`${old}/share.jpg`)).toBe(false);
    folders[piece.published] = next;
    expect((await ask('piece', piece.published)).status).toBe(200);
  });
});

it('goes when its picture goes', async () => {
  const { coverImageKey } = await images.processCourseCover(
    piece.small,
    await picture(900, 900)
  );
  const own = coverImageKey.replace(
    `courses/${piece.small}/cover`,
    `${user}/content-thumbnails/${piece.small}`
  );
  for (const size of ['sm', 'md', 'lg', 'xl']) {
    const stored = objects.get(`${coverImageKey}/${size}.webp`);
    if (stored) objects.set(`${own}/${size}.webp`, stored);
  }
  await db
    .update(schema.content)
    .set({ thumbnailUrl: urlOf(own) })
    .where(eq(schema.content.id, piece.small));
  expect((await ask('piece', piece.small, own)).status).toBe(200);
  expect(objects.has(`${own}/share.jpg`)).toBe(true);

  await images.deleteContentThumbnail(piece.small, user);
  expect([...objects.keys()].filter((key) => key.startsWith(own))).toEqual([]);
  expect((await ask('piece', piece.small, own)).status).toBe(404);
});
