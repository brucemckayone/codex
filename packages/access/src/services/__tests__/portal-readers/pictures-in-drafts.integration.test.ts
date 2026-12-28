/**
 * The clean-up of pictures knows the two places the portal maker keeps them:
 * the draft somebody is writing, and a published portal's own choices. A
 * picture named in either is in use, though no old page and no column names it.
 */

import type { R2Service } from '@codex/cloudflare-clients';
import { courses, portalDrafts } from '@codex/database/schema';
import {
  ImageProcessingService,
  OrphanedFileService,
} from '@codex/image-processing';
import type { PortalDoc } from '@codex/shared-types';
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import {
  type PortalReadersWorld,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';

const db = setupTestDatabase();
const sweep = new OrphanedFileService({ db, environment: 'test' });
const NONCE = '0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f';
let world: PortalReadersWorld;
let live: string;

beforeEach(async () => {
  world = await portalReadersWorld(db, 'draft-pictures');
  live = world.portal('live');
}, 60_000);
afterEach(() => world.clear());
afterAll(teardownTestDatabase);

const picture = (key: string) => ({ key, w: 1200, h: 800 });
const draft = (doc: Partial<PortalDoc>, courseId = live) =>
  db.insert(portalDrafts).values({
    courseId,
    organizationId: world.orgId,
    doc: doc as PortalDoc,
    rev: 1,
  });

it.each([
  'course_cover',
  'course_guide',
  'stage_picture',
] as const)('keeps a %s that only a draft names', async (imageType) => {
  const [entity, base] = {
    course_cover: [live, `courses/${live}/cover`],
    course_guide: [live, `courses/${live}/guide`],
    // A stage of the draft's own: no row of it exists yet.
    stage_picture: [NONCE, `course-stages/${NONCE}/picture`],
  }[imageType] as [string, string];
  const key = `${base}/${NONCE}`;
  const inUse = () =>
    sweep.isStillFolderReferenced({ imageType, originalEntityId: entity }, key);

  expect(await inUse()).toBe(false);
  // In a page's own answers that is not in use now, which are kept too.
  await draft({ choices: { through: { world: picture(key) } } });
  expect(await inUse()).toBe(true);
  await db
    .update(portalDrafts)
    .set({ doc: null })
    .where(eq(portalDrafts.courseId, live));
  expect(await inUse()).toBe(false);
});

// A picture its row lets go of is deleted at once, and the sweep never asked.
it('leaves one a draft names when today’s builder drops it', async () => {
  const remove = vi.fn(async () => {});
  const images = new ImageProcessingService({
    db,
    environment: 'test',
    r2Service: { delete: remove } as unknown as R2Service,
    r2PublicUrlBase: 'https://pictures.test',
  });
  const key = `courses/${live}/cover/1200x800-0f0f0f0f`;
  const drop = (droppedKey = key) =>
    images.deleteDroppedStill({
      imageType: 'course_cover',
      entityType: 'course',
      entityId: live,
      droppedKey,
    });
  await draft({ cover: { ...picture(key), drawn: null } });
  await drop();
  expect(remove).not.toHaveBeenCalled();
  // One from before sized folders, in the folder this one is in.
  await drop(`courses/${live}/cover`);
  expect(remove).toHaveBeenCalled();
  remove.mockClear();
  await db
    .update(portalDrafts)
    .set({ doc: null })
    .where(eq(portalDrafts.courseId, live));
  await drop();
  expect(remove).toHaveBeenCalled();
});

it('lets go of what a deleted portal’s draft named', async () => {
  const key = `courses/${live}/cover/${NONCE}`;
  await draft({ cover: { ...picture(key), drawn: null } });
  await db
    .update(courses)
    .set({ deletedAt: new Date() })
    .where(eq(courses.id, live));
  expect(
    await sweep.isStillFolderReferenced(
      { imageType: 'course_cover', originalEntityId: live },
      key
    )
  ).toBe(false);
});

it('keeps a drawing of a cover by both its cover and its word', async () => {
  const cover = `courses/${live}/cover/${NONCE}`;
  const drawing = (word: string) =>
    sweep.isCoverEngravingReferenced({
      r2Key: `${cover}/${word}-paper.webp`,
      originalEntityId: live,
    });
  const word = 'marrow-aaaaaaaa';
  const placed = await drawing(word);
  expect(placed).toBe(false);
  await draft({ cover: { ...picture(cover), drawn: word } });
  expect(await drawing(word)).toBe(true);
  expect(await drawing('marrow-bbbbbbbb')).toBe(false);
  await db
    .update(courses)
    .set({ deletedAt: new Date() })
    .where(eq(courses.id, live));
  expect(await drawing(word)).toBe(false);
});

it('keeps a page’s picture in a draft, or in what was published', async () => {
  const key = `landing-pages/${world.id('page live')}/images/${NONCE}`;
  const inUse = () => sweep.isPageImageReferenced(key);
  expect(await inUse()).toBe(false);
  await db
    .update(courses)
    .set({ pageChoices: { today: { picture: picture(key) } } })
    .where(eq(courses.id, live));
  expect(await inUse()).toBe(true);
  await db
    .update(courses)
    .set({ pageChoices: null })
    .where(eq(courses.id, live));
  expect(await inUse()).toBe(false);
  await draft({ choices: { today: { picture: picture(key) } } });
  expect(await inUse()).toBe(true);
});
