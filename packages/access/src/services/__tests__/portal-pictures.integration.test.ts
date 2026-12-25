/**
 * The picture of a stage and the guide's photograph: which row holds each, who
 * may write it, what a page is given of it, and where its files go when the
 * stage is dropped.
 *
 * Real DB. Every row hangs off this file's own organisation and people.
 */
import {
  courseStages,
  courses,
  landingPages,
  orphanedImageFiles,
} from '@codex/database/schema';
import { OrphanedFileService } from '@codex/image-processing';
import { createUniqueSlug, takeFirst } from '@codex/test-utils';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { CourseJourneyService } from '../course-journey-service';
import { portalWorld } from './helpers/portal-world';

const CDN = 'https://cdn.test';
const world = await portalWorld();
const { db, orgId, newOrg, portal, page, stage } = world;
const journey = new CourseJourneyService({
  db,
  environment: 'test',
  offers: undefined,
  orphanedFileService: new OrphanedFileService({ db, environment: 'test' }),
});

const stages: string[] = [];
afterAll(async () => {
  if (stages.length > 0) {
    await db
      .delete(orphanedImageFiles)
      .where(inArray(orphanedImageFiles.originalEntityId, stages));
  }
  await world.clear();
});

/** A portal with its page and two stages. */
async function made() {
  const { id: courseId, stageId } = await portal();
  await page(courseId);
  const second = await stage(courseId, 2);
  stages.push(stageId, second);
  const { id: pageId, slug } = takeFirst(
    await db
      .select({ id: landingPages.id, slug: landingPages.slug })
      .from(landingPages)
      .where(eq(landingPages.subjectId, courseId))
  );
  return { courseId, pageId, slug, stageId, second };
}
const newKey = (stageId: string, nonce = '0a1b2c3d') =>
  `course-stages/${stageId}/picture/1600x900-${nonce}`;
const guideKeyOf = (courseId: string) =>
  `courses/${courseId}/guide/900x1200-0a1b2c3d`;
const stored = async (stageId: string) =>
  takeFirst(
    await db
      .select({ key: courseStages.pictureKey })
      .from(courseStages)
      .where(eq(courseStages.id, stageId))
  ).key;
/** The curriculum as the editor sends it back: it says nothing of pictures. */
const kept = (id: string | null, name: string) => ({
  id,
  name,
  gloss: null,
  practices: [],
});

describe('a picture of its own', () => {
  it('a stage’s is the stage’s, in the studio and on the sales page', async () => {
    const p = await made();
    const target = { for: 'stage', stageId: p.stageId } as const;
    expect(await journey.getPortalPicture(orgId, p.pageId, target)).toEqual({
      owner: {
        imageType: 'stage_picture',
        entityType: 'course_stage',
        entityId: p.stageId,
      },
      key: null,
    });
    const key = newKey(p.stageId);
    await journey.setPortalPicture(orgId, p.pageId, target, key);
    expect(await journey.getPortalPicture(orgId, p.pageId, target)).toEqual(
      expect.objectContaining({ key })
    );

    const url = `${CDN}/${key}/lg.webp`;
    const editor = await journey.getCourseCurriculumForEditor(
      orgId,
      p.courseId,
      CDN
    );
    const sales = await journey.getCoursePage(orgId, p.slug, CDN);
    for (const list of [editor.stages, sales?.stages]) {
      expect(list?.map((s) => [s.id, s.pictureUrl])).toEqual([
        [p.stageId, url],
        [p.second, null],
      ]);
    }
  });

  it('the guide’s is the portal’s, beside the frame of their film', async () => {
    const p = await made();
    const target = { for: 'guide' } as const;
    const { owner } = await journey.getPortalPicture(orgId, p.pageId, target);
    expect(owner).toEqual({
      imageType: 'course_guide',
      entityType: 'course',
      entityId: p.courseId,
    });
    const media = () => journey.getJourneySellMedia(orgId, p.pageId, CDN);
    const preview = () => journey.getCourseSellPreview(p.courseId, CDN);
    expect((await media()).guidePictureUrl).toBeNull();
    expect((await preview())?.guidePictureUrl).toBeNull();

    const key = guideKeyOf(p.courseId);
    await journey.setPortalPicture(orgId, p.pageId, target, key);
    const url = `${CDN}/${key}/lg.webp`;
    expect((await media()).guidePictureUrl).toBe(url);
    expect(await preview()).toMatchObject({
      guidePictureUrl: url,
      guidePortraitUrl: null,
    });
    // A write of the films says what it holds, too.
    const saved = await journey.updateJourneySellMedia(
      orgId,
      p.pageId,
      {
        introVideoMediaId: null,
        previewVideoMediaId: null,
        guideVideoMediaId: null,
        guidePortraitMediaId: null,
        heroMediaId: null,
        signatureMediaId: null,
      },
      CDN
    );
    expect(saved.guidePictureUrl).toBe(url);
  });

  it('answers the picture it really replaced, and none when there was none', async () => {
    const p = await made();
    for (const target of [
      { for: 'stage', stageId: p.stageId },
      { for: 'guide' },
    ] as const) {
      const set = (key: string | null) =>
        journey.setPortalPicture(orgId, p.pageId, target, key);
      expect(await set('one')).toEqual({ replaced: null });
      expect(await set('two')).toEqual({ replaced: 'one' });
      expect(await set(null)).toEqual({ replaced: 'two' });
      expect(await set(null)).toEqual({ replaced: null });
    }
  });

  it('two uploads at once: each answers a different one, so no file is forgotten', async () => {
    const p = await made();
    const target = { for: 'stage', stageId: p.stageId } as const;
    const set = (key: string) =>
      journey.setPortalPicture(orgId, p.pageId, target, key);
    await set('before');
    const answers = await Promise.all([set('mine'), set('theirs')]);
    const now = await stored(p.stageId);
    // Whoever wrote last replaced the other's; the first replaced the old one.
    expect(answers.map((a) => a.replaced).sort()).toEqual(
      ['before', now === 'mine' ? 'theirs' : 'mine'].sort()
    );
  });
});

describe('what it refuses, before anything is stored', () => {
  it('a stage of another portal, one that was dropped, and another space', async () => {
    const mine = await made();
    const other = await made();
    const elsewhere = await newOrg();
    await db
      .update(courseStages)
      .set({ deletedAt: new Date() })
      .where(eq(courseStages.id, mine.second));

    const cases = [
      [orgId, { for: 'stage', stageId: other.stageId }],
      [orgId, { for: 'stage', stageId: mine.second }],
      [elsewhere, { for: 'stage', stageId: mine.stageId }],
      [elsewhere, { for: 'guide' }],
    ] as const;
    for (const [space, target] of cases) {
      await expect(
        journey.getPortalPicture(space, mine.pageId, target)
      ).rejects.toMatchObject({ statusCode: 404 });
      await expect(
        journey.setPortalPicture(space, mine.pageId, target, 'theirs')
      ).rejects.toMatchObject({ statusCode: 404 });
    }
    for (const id of [other.stageId, mine.second, mine.stageId]) {
      expect(await stored(id)).toBeNull();
    }
    const [course] = await db
      .select({ key: courses.guidePictureKey })
      .from(courses)
      .where(eq(courses.id, mine.courseId));
    expect(course?.key).toBeNull();
  });

  it('a page of another space, whatever portal it says it sells', async () => {
    const mine = await made();
    const elsewhere = await newOrg();
    const { id: theirPage } = takeFirst(
      await db
        .insert(landingPages)
        .values({
          organizationId: elsewhere,
          creatorId: world.creator,
          pageType: 'course',
          subjectType: 'course',
          subjectId: mine.courseId,
          slug: createUniqueSlug('theirs'),
          title: 'Not theirs to sell',
        })
        .returning()
    );
    for (const target of [
      { for: 'stage', stageId: mine.stageId },
      { for: 'guide' },
    ] as const) {
      await expect(
        journey.getPortalPicture(elsewhere, theirPage, target)
      ).rejects.toMatchObject({ statusCode: 404 });
      await expect(
        journey.setPortalPicture(elsewhere, theirPage, target, 'theirs')
      ).rejects.toMatchObject({ statusCode: 404 });
    }
    expect(await stored(mine.stageId)).toBeNull();
  });

  it('either, once the portal is deleted', async () => {
    const p = await made();
    await db
      .update(courses)
      .set({ deletedAt: new Date() })
      .where(eq(courses.id, p.courseId));
    for (const target of [
      { for: 'stage', stageId: p.stageId },
      { for: 'guide' },
    ] as const) {
      await expect(
        journey.setPortalPicture(orgId, p.pageId, target, 'x')
      ).rejects.toMatchObject({ statusCode: 404 });
    }
  });
});

describe('a save of the curriculum', () => {
  it('leaves a stage its picture, and answers it', async () => {
    const p = await made();
    const key = newKey(p.stageId);
    await journey.setPortalPicture(
      orgId,
      p.pageId,
      { for: 'stage', stageId: p.stageId },
      key
    );
    const saved = await journey.saveCurriculum(
      orgId,
      p.courseId,
      {
        stages: [kept(p.second, 'Now first'), kept(p.stageId, 'Now second')],
      },
      CDN
    );
    expect(saved.stages.map((s) => s.pictureUrl)).toEqual([
      null,
      `${CDN}/${key}/lg.webp`,
    ]);
    expect(await stored(p.stageId)).toBe(key);
    expect(await handedOver(p.stageId)).toEqual([]);
  });

  it('hands the files of a dropped stage’s picture to the sweep, which finds no stage holding them', async () => {
    const p = await made();
    const key = newKey(p.second);
    await journey.setPortalPicture(
      orgId,
      p.pageId,
      { for: 'stage', stageId: p.second },
      key
    );
    const sweep = new OrphanedFileService({ db, environment: 'test' });
    const held = () =>
      sweep.isStillFolderReferenced(
        { imageType: 'stage_picture', originalEntityId: p.second },
        key
      );
    expect(await held()).toBe(true);
    await journey.saveCurriculum(orgId, p.courseId, {
      stages: [kept(p.stageId, 'The only one')],
    });
    expect(await handedOver(p.second)).toEqual(
      ['lg', 'md', 'sm', 'xl'].map((size) => ({
        r2Key: `${key}/${size}.webp`,
        imageType: 'stage_picture',
        type: 'course_stage',
        status: 'pending',
      }))
    );
    expect(await held()).toBe(false);
  });

  it('never hands over a file that is not the dropped stage’s own', async () => {
    const p = await made();
    await db
      .update(courseStages)
      .set({ pictureKey: newKey(p.stageId) })
      .where(eq(courseStages.id, p.second));
    await journey.saveCurriculum(orgId, p.courseId, {
      stages: [kept(p.stageId, 'The only one')],
    });
    expect(await handedOver(p.second)).toEqual([]);
  });

  it('stands, whatever becomes of the files', async () => {
    const p = await made();
    await db
      .update(courseStages)
      .set({ pictureKey: newKey(p.second) })
      .where(eq(courseStages.id, p.second));
    const failing = new CourseJourneyService({
      db,
      environment: 'test',
      offers: undefined,
      orphanedFileService: {
        recordOrphanedFiles: () => Promise.reject(new Error('no answer')),
      } as unknown as OrphanedFileService,
    });
    const saved = await failing.saveCurriculum(orgId, p.courseId, {
      stages: [kept(p.stageId, createUniqueSlug('still-saved'))],
    });
    expect(saved.stages).toHaveLength(1);
  });
});

/** What the sweep was given of a stage's. */
async function handedOver(stageId: string) {
  const rows = await db
    .select({
      r2Key: orphanedImageFiles.r2Key,
      imageType: orphanedImageFiles.imageType,
      type: orphanedImageFiles.originalEntityType,
      status: orphanedImageFiles.status,
    })
    .from(orphanedImageFiles)
    .where(eq(orphanedImageFiles.originalEntityId, stageId));
  return rows.sort((a, b) => a.r2Key.localeCompare(b.r2Key));
}
