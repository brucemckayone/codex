/**
 * The pictures of a draft: where each is kept, and what the clean-up is told.
 * One that no document names is deleted a week after it was let go of, and one
 * that any names never is.
 */

import type { R2Service } from '@codex/cloudflare-clients';
import {
  courseStages,
  courses,
  orphanedImageFiles,
} from '@codex/database/schema';
import {
  type DraftPicture,
  draftPictureFiles,
  ImageProcessingService,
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
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type { PicturePlace } from '../../portal-maker/portal-maker-service';
import { docOf, makerOn, PICTURES, stageOf } from '../helpers/portal-maker';

const db = setupTestDatabase();
const maker = makerOn(db);
const sweep = new OrphanedFileService({ db, environment: 'test' });
const DAY = 86_400_000;
let world: PortalReadersWorld;
let me: string;
let live: string;

/** Every key here stands in a folder of one of these. */
const mine = () => [
  live,
  world.id('new stage'),
  world.id('page live'),
  world.stage('live', 'one'),
];
const ofMine = () =>
  or(...mine().map((id) => like(orphanedImageFiles.r2Key, `%${id}%`)));
const clear = () => db.delete(orphanedImageFiles).where(ofMine());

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

/** What an upload leaves behind: its files are known, and nothing names them. */
const upload = (...pictures: DraftPicture[]) =>
  sweep.recordForDraft(draftPictureFiles(pictures));

/** The folders the clean-up would look at so many days from now, and delete. */
async function gone(days: number, settle = false): Promise<string[]> {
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
    if (used) {
      // As the clean-up does, and never looks at that row again.
      if (settle) await sweep.markRetained(orphan.id, 'in use');
      continue;
    }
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
    await maker.spotFor(world.orgId, live, place);
    expect(
      await maker.kept(place, { key, url: 'https://pictures.test/a' })
    ).toEqual({ key, w: 1200, h: 800, address: 'https://pictures.test/a' });
    expect(await gone(6)).toEqual([]);
    expect(await gone(8)).toEqual([key]);
    await save(live, 0, naming(key));
    expect(await gone(8)).toEqual([]);
  });

  it('that a save lets go of has a week from then, for an undo', async () => {
    const [, key, naming] = placed[kind]();
    await upload({ key });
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
    await upload({ key });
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
  await upload({ key });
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
    await maker.kept(place, { key, url: 'a', width: 40, height: 30 })
  ).toEqual({ key, w: 40, h: 30, address: 'a' });
  const naming = { choices: { breath: { world: picture(key) } } };
  await upload({ key });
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
  await maker.drawn(key, 'mono-aaaaaaaa');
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

/** Today's builder, and what it deletes. */
function builder() {
  const remove = vi.fn(async () => {});
  const images = new ImageProcessingService({
    db,
    environment: 'test',
    r2Service: { delete: remove } as unknown as R2Service,
    r2PublicUrlBase: PICTURES,
    orphanedFileService: sweep,
  });
  return { images, remove };
}

it.each([
  ['a cover', sized],
  // The sweep can't place such a cover, but it can its drawings.
  ['one from before sized folders', (base: string) => base],
])('a drawing of %s that today’s builder drops stays while a draft names it', async (_, folder) => {
  const key = folder(`courses/${live}/cover`);
  const drawn = (word: string | null) => ({
    cover: { ...picture(key), drawn: word },
  });
  const { images, remove } = builder();
  await save(live, 0, drawn('mono-aaaaaaaa'));
  await images.dropCoverEngraving({
    courseId: live,
    coverImageKey: key,
    word: 'mono-aaaaaaaa',
  });
  expect(remove).not.toHaveBeenCalled();
  expect(await gone(8, true)).toEqual([]);
  await save(live, 1, drawn(null));
  expect(await gone(6)).toEqual([]);
  expect(await gone(8)).toEqual([
    `${key}/mono-aaaaaaaa-dark.webp`,
    `${key}/mono-aaaaaaaa-paper.webp`,
  ]);
});

describe('a picture that a copy names too', () => {
  const cover = (key: string) => ({ cover: { ...picture(key), drawn: null } });
  const copyOf = async (key: string) =>
    (await maker.make(world.orgId, me, { doc: docOf(cover(key)) })).id;
  /** The first portal's, with a copy of it that names the same cover. */
  async function shared() {
    const key = sized(`courses/${live}/cover`);
    await upload({ key });
    await save(live, 0, cover(key));
    return { key, copy: await copyOf(key) };
  }

  it('is there for the one when the other lets go of it', async () => {
    const { key, copy } = await shared();
    await save(live, 1);
    expect(await gone(8)).toEqual([]);
    await save(live, 2, cover(key));
    await save(copy, 1);
    expect(await gone(8)).toEqual([]);
  });

  it('goes a week after the last of them lets go, whichever that is', async () => {
    const { key, copy } = await shared();
    await save(live, 1);
    // The clean-up finds it in use, and is done with what it was told.
    expect(await gone(8, true)).toEqual([]);
    await save(copy, 1);
    expect(await gone(6)).toEqual([]);
    expect(await gone(8)).toEqual([key]);
  });

  it('goes then too when today’s builder replaced it meanwhile', async () => {
    const key = sized(`courses/${live}/cover`);
    const { images, remove } = builder();
    // Uploaded in today's builder: nothing was written down of it.
    const copy = await copyOf(key);
    await images.deleteDroppedStill({
      imageType: 'course_cover',
      entityType: 'course',
      entityId: live,
      droppedKey: key,
    });
    expect(remove).not.toHaveBeenCalled();
    expect(await gone(8, true)).toEqual([]);
    await save(copy, 1);
    expect(await gone(8)).toEqual([key]);
  });
});

/** Of two portals the second was made from the first, and is live by itself. */
describe.each([
  'cover',
  'guide',
  'stage',
] as const)('the %s of a portal that was made from another', (kind) => {
  const column = {
    cover: 'coverImageKey',
    guide: 'guidePictureKey',
  } as const;
  const base = () =>
    ({
      cover: `courses/${live}/cover`,
      guide: `courses/${live}/guide`,
      stage: `course-stages/${world.stage('live', 'one')}/picture`,
    })[kind];
  const names = async (portal: 'live' | 'second', key: string | null) =>
    kind === 'stage'
      ? db
          .update(courseStages)
          .set({ pictureKey: key })
          .where(eq(courseStages.id, world.stage(portal, 'one')))
      : db
          .update(courses)
          .set({ [column[kind]]: key })
          .where(eq(courses.id, world.portal(portal)));
  const owner = () =>
    ({
      cover: {
        imageType: 'course_cover',
        entityType: 'course',
        entityId: live,
      },
      guide: {
        imageType: 'course_guide',
        entityType: 'course',
        entityId: live,
      },
      stage: {
        imageType: 'stage_picture',
        entityType: 'course_stage',
        entityId: world.stage('live', 'one'),
      },
    })[kind];

  it('stays when the first one drops it, and goes with the second', async () => {
    const key = sized(base());
    const { images, remove } = builder();
    await names('second', key);
    // Whether today's builder drops it, or a publish does.
    await images.deleteDroppedStill({ ...owner(), droppedKey: key } as never);
    expect(remove).not.toHaveBeenCalled();
    expect(await gone(8)).toEqual([]);
    await names('second', null);
    expect(await gone(8)).toEqual([key]);
  });

  it('goes with the second when that is deleted', async () => {
    const key = sized(base());
    await upload({ key });
    await names('second', key);
    expect(await gone(8)).toEqual([]);
    await db
      .update(courses)
      .set({ deletedAt: new Date() })
      .where(eq(courses.id, world.portal('second')));
    expect(await gone(8)).toEqual([key]);
  });
});

it('the drawings of a cover stay while any live portal shows them', async () => {
  const key = sized(`courses/${live}/cover`);
  const word = 'mono-aaaaaaaa';
  await upload({ key, word });
  const shows = (coverEngraving: string | null) =>
    db
      .update(courses)
      .set({ coverImageKey: key, coverEngraving })
      .where(eq(courses.id, world.portal('second')));
  await shows(word);
  const { images, remove } = builder();
  await images.dropCoverEngraving({
    courseId: live,
    coverImageKey: key,
    word,
  });
  expect(remove).not.toHaveBeenCalled();
  expect(await gone(8)).toEqual([]);
  await shows('mono-bbbbbbbb');
  expect(await gone(8)).toHaveLength(2);
});

it('a key that no upload made is never handed to the clean-up', async () => {
  const page = `landing-pages/${world.id('page live')}`;
  await save(live, 0, {
    cover: {
      ...picture(sized(`courses/${live}/cover`)),
      drawn: 'mono-aaaaaaaa',
    },
    stages: [
      stageOf(stage(), [], {
        picture: picture(sized(`course-stages/${stage()}/picture`)),
      }),
    ],
    choices: {
      breath: { world: picture(`${page}/images/${world.id('made up')}`) },
    },
  });
  await save(live, 1);
  expect(await db.select().from(orphanedImageFiles).where(ofMine())).toEqual(
    []
  );
});

it('a stage’s picture is for a stage of this portal, or for a new one', async () => {
  const spot = (stageId: string) =>
    maker.spotFor(world.orgId, live, { for: 'stage', stageId });
  // Its files are named after neither: a picture's address is public, and a
  // stage's id is not while it is only in a draft.
  const { owner } = await spot(stage());
  expect(owner).toMatchObject({
    entityType: 'course_stage',
    entityId: expect.stringMatching(/^[0-9a-f-]{36}$/),
  });
  expect(owner?.entityId).not.toBe(stage());
  expect((await spot(stage())).owner).not.toEqual(owner);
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
