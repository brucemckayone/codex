/**
 * The pictures of a draft: where each is kept, and what the clean-up is told.
 * One that no document names is deleted a week after it was let go of, and one
 * that any names never is.
 */
import { courses, orphanedImageFiles } from '@codex/database/schema';
import {
  OrphanedFileService,
  pageImageKeyOfObject,
} from '@codex/image-processing';
import type { PortalDoc } from '@codex/shared-types';
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import {
  type PortalReadersWorld,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { eq, like, or } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PicturePlace } from '../../portal-maker/portal-maker-service';
import { docOf, makerOn, stageOf } from '../helpers/portal-maker';

const db = setupTestDatabase();
const maker = makerOn(db);
const sweep = new OrphanedFileService({ db, environment: 'test' });
const DAY = 86_400_000;
let world: PortalReadersWorld;
let me: string;
let live: string;

/** Every key here stands in a folder of one of these. */
const mine = () => [live, world.id('new stage'), world.id('page live')];
const clear = () =>
  db
    .delete(orphanedImageFiles)
    .where(
      or(...mine().map((id) => like(orphanedImageFiles.r2Key, `%${id}%`)))
    );

beforeEach(async () => {
  world = await portalReadersWorld(db, 'maker-pictures');
  me = world.person('team');
  live = world.portal('live');
  await clear();
}, 60_000);
afterEach(async () => {
  await clear();
  await world.clear();
});
afterAll(teardownTestDatabase);

const save = (id: string, rev: number, over: Partial<PortalDoc> = {}) =>
  maker.save(world.orgId, id, me, { rev, doc: docOf(over), changes: 1 });
const sized = (base: string) => `${base}/1200x800-0f0f0f0f`;
const picture = (key: string) => ({ key, w: 1200, h: 800 });

/** The folders the clean-up would look at so many days from now, and delete. */
async function gone(days: number): Promise<string[]> {
  const due = await sweep.getPendingOrphans(
    5000,
    new Date(Date.now() + days * DAY)
  );
  const folders = new Set<string>();
  for (const orphan of due) {
    const { r2Key, imageType } = orphan;
    if (!mine().some((id) => r2Key.includes(id))) continue;
    const folder = r2Key.slice(0, r2Key.lastIndexOf('/'));
    const used =
      imageType === 'page_image'
        ? await sweep.isPageImageReferenced(pageImageKeyOfObject(r2Key) ?? '')
        : imageType === 'course_engraving'
          ? await sweep.isCoverEngravingReferenced(orphan)
          : await sweep.isStillFolderReferenced(orphan, folder);
    // Not placed is not decided: the clean-up would leave it for good.
    expect(used, r2Key).not.toBeNull();
    if (used) continue;
    folders.add(imageType === 'course_engraving' ? r2Key : folder);
  }
  return [...folders].sort();
}

const stage = () => world.id('new stage');
const placed: Record<
  'cover' | 'guide' | 'stage',
  () => [PicturePlace, string, (key: string) => Partial<PortalDoc>]
> = {
  cover: () => [
    { for: 'cover' },
    sized(`courses/${live}/cover`),
    (key) => ({ cover: { ...picture(key), drawn: null } }),
  ],
  guide: () => [
    { for: 'guide' },
    sized(`courses/${live}/guide`),
    (key) => ({ guide: { ...docOf().guide, picture: picture(key) } }),
  ],
  stage: () => [
    { for: 'stage', stageId: stage() },
    sized(`course-stages/${stage()}/picture`),
    (key) => ({ stages: [stageOf(stage(), [], { picture: picture(key) })] }),
  ],
};

describe.each(['cover', 'guide', 'stage'] as const)('a %s', (kind) => {
  it('waits a week for a save to name it, and is gone if none does', async () => {
    const [place, key, naming] = placed[kind]();
    const spot = await maker.spotFor(world.orgId, live, place);
    expect(
      await maker.kept(spot, place, { key, url: 'https://pictures.test/a' })
    ).toEqual({ key, w: 1200, h: 800, address: 'https://pictures.test/a' });
    expect(await gone(6)).toEqual([]);
    expect(await gone(8)).toEqual([key]);
    await save(live, 0, naming(key));
    expect(await gone(8)).toEqual([]);
  });

  it('that a save lets go of has a week from then, for an undo', async () => {
    const [, key, naming] = placed[kind]();
    await save(live, 0, naming(key));
    expect(await gone(8)).toEqual([]);
    await save(live, 1);
    expect(await gone(6)).toEqual([]);
    expect(await gone(8)).toEqual([key]);
    // Brought back, and let go of again five days on: its week starts again.
    await save(live, 2, naming(key));
    expect(await gone(8)).toEqual([]);
    await db
      .update(orphanedImageFiles)
      .set({ orphanedAt: new Date(Date.now() - 5 * DAY) })
      .where(like(orphanedImageFiles.r2Key, `${key}/%`));
    await save(live, 3);
    expect(await gone(3)).toEqual([]);
    expect(await gone(8)).toEqual([key]);
  });

  it('goes with a draft that is thrown away, unless it is live', async () => {
    const [, key, naming] = placed[kind]();
    await save(live, 0, naming(key));
    await maker.discard(world.orgId, live, me, 1, undefined);
    expect(await gone(8)).toEqual([key]);
    if (kind !== 'cover') return;
    await db
      .update(courses)
      .set({ coverImageKey: key })
      .where(eq(courses.id, live));
    expect(await gone(8)).toEqual([]);
  });
});

it('an old page’s first picture can become the cover, and be let go', async () => {
  const key = sized(`courses/${live}/hero`);
  const picked = { ...picture(key), drawn: null };
  await save(live, 0, { firstPicture: picture(key) });
  await save(live, 1, { cover: picked });
  expect(await gone(8)).toEqual([]);
  expect(await maker.coverToDraw(world.orgId, live, key)).toMatchObject({
    coverImageKey: key,
  });
  await save(live, 2);
  expect(await gone(6)).toEqual([]);
  expect(await gone(8)).toEqual([key]);
  // The page people have still shows it.
  await db
    .update(courses)
    .set({ heroImageKey: key })
    .where(eq(courses.id, live));
  expect(await gone(8)).toEqual([]);
});

it('a page’s own picture has the size it was uploaded in', async () => {
  const place = { for: 'choice' } as const;
  const spot = await maker.spotFor(world.orgId, live, place);
  expect(spot.pageId).toBe(world.id('page live'));
  const key = `landing-pages/${spot.pageId}/images/${world.id('an image')}`;
  expect(
    await maker.kept(spot, place, { key, url: 'a', width: 40, height: 30 })
  ).toEqual({ key, w: 40, h: 30, address: 'a' });
  const naming = { choices: { breath: { world: picture(key) } } };
  await save(live, 0, naming);
  await save(live, 1);
  expect(await gone(6)).toEqual([]);
  expect(await gone(8)).toEqual([key]);
  await save(live, 2, naming);
  expect(await gone(8)).toEqual([]);
});

it('a cover drawn again lets the last two drawings go, and not the cover', async () => {
  const key = sized(`courses/${live}/cover`);
  const drawn = (word: string | null) => ({
    cover: { ...picture(key), drawn: word },
  });
  await maker.drawn(live, key, 'mono-aaaaaaaa');
  await save(live, 0, drawn('mono-aaaaaaaa'));
  expect(await gone(8)).toEqual([]);
  await save(live, 1, drawn('mono-bbbbbbbb'));
  const first = [
    `${key}/mono-aaaaaaaa-dark.webp`,
    `${key}/mono-aaaaaaaa-paper.webp`,
  ];
  expect(await gone(6)).toEqual([]);
  expect(await gone(8)).toEqual(first);
});

it('a copy lets go of nothing that stands in the first one’s folder', async () => {
  const key = sized(`courses/${live}/cover`);
  const { id } = await maker.make(world.orgId, me, {
    doc: docOf({ cover: { ...picture(key), drawn: null } }),
  });
  await save(id, 1);
  expect(await gone(8)).toEqual([]);
  // And while the copy names it, the first can't lose it for them both.
  await save(id, 2, { cover: { ...picture(key), drawn: null } });
  await save(live, 0, { cover: { ...picture(key), drawn: null } });
  await save(live, 1);
  expect(await gone(8)).toEqual([]);
});

it('a stage’s picture is for a stage of this portal, or for a new one', async () => {
  const spot = (stageId: string) =>
    maker.spotFor(world.orgId, live, { for: 'stage', stageId });
  expect(await spot(stage())).toMatchObject({
    owner: { entityType: 'course_stage', entityId: stage() },
  });
  await expect(spot(world.stage('live', 'one'))).resolves.toBeDefined();
  await expect(spot(world.stage('second', 'one'))).rejects.toMatchObject({
    statusCode: 400,
  });
});

it('a cover is drawn for the space that has it, whichever portal names it', async () => {
  const toDraw = (key: string) => maker.coverToDraw(world.orgId, live, key);
  const other = await portalReadersWorld(db, 'maker-pictures-other');
  try {
    for (const name of ['live', 'second', 'deleted'] as const) {
      const key = sized(`courses/${world.portal(name)}/cover`);
      expect(await toDraw(key), name).toEqual({
        courseId: world.portal(name),
        coverImageKey: key,
        coverEngraving: null,
      });
    }
    for (const key of [
      sized(`courses/${other.portal('live')}/cover`),
      sized(`courses/${live}/guide`),
      `courses/${live}/cover/../../secrets/cover/a`,
      `x/courses/${live}/cover/a`,
      `courses/${live}/cover`,
    ]) {
      await expect(toDraw(key), key).rejects.toMatchObject({ statusCode: 404 });
    }
  } finally {
    await other.clear();
  }
});
