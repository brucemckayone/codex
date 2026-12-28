/**
 * Today's builder and a portal that was published from the maker. It is written
 * in the maker alone from then on, and an old tab, or a request that was on its
 * way, must not put back what it held: every write is refused, and says where
 * the portal is edited now. A portal that wasn't is written as before.
 */
import { portalLock } from '@codex/database';
import {
  courseStages,
  courses,
  courseTierAccess,
  landingPages,
  stagePractices,
  stripeConnectAccounts,
} from '@codex/database/schema';
import {
  ConflictError,
  NotFoundError,
  PortalInMakerError,
} from '@codex/service-errors';
import type { PortalDoc, PortalWords } from '@codex/shared-types';
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import {
  type PortalReadersWorld,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { asc, eq, inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, expect, it } from 'vitest';
import { CourseAccessService } from '../../course-access-service';
import { CourseJourneyService } from '../../course-journey-service';
import {
  canBePaid,
  docOf,
  makerOn,
  meanwhile,
  PICTURES,
  stageOf,
} from '../helpers/portal-maker';

const db = setupTestDatabase();
const maker = makerOn(db);
const config = { db, environment: 'test' as const, offers: undefined };
const journey = new CourseJourneyService(config);
const access = new CourseAccessService(config);
let world: PortalReadersWorld;
let org: string;
let live: string;

beforeEach(async () => {
  world = await portalReadersWorld(db, 'todays-builder');
  org = world.orgId;
  live = world.portal('live');
  await canBePaid(db, world.person('creator'), org);
}, 60_000);
afterEach(async () => {
  await db
    .delete(stripeConnectAccounts)
    .where(eq(stripeConnectAccounts.userId, world.person('creator')));
  await world.clear();
});
afterAll(teardownTestDatabase);

const publish = async () => {
  const { rev } = await maker.save(org, live, world.person('team'), {
    rev: 0,
    changes: 1,
    doc: docOf({
      stages: [stageOf(world.stage('live', 'one'), [world.piece('paid')])],
      price: {
        once: 4000,
        monthly: 700,
        yearly: 7000,
        memberships: [world.tierAll, world.tierOther],
      },
    }),
  });
  const { liveRev } = await maker.open(
    org,
    live,
    world.person('team'),
    PICTURES
  );
  await maker.publish(org, live, world.person('team'), { rev, liveRev });
};
const pageOf = async (courseId: string) => {
  const [page] = await db
    .select({ id: landingPages.id })
    .from(landingPages)
    .where(eq(landingPages.subjectId, courseId));
  if (!page) throw new Error('no page');
  return page.id;
};
const stageIn = async (courseId: string) => {
  const [stage] = await db
    .select({ id: courseStages.id })
    .from(courseStages)
    .where(eq(courseStages.courseId, courseId))
    .orderBy(asc(courseStages.sortOrder));
  return stage?.id ?? '';
};

/** What a publish writes there, which says that the portal is the maker's. */
const wordsOf = ({ guide, ...doc }: PortalDoc): PortalWords => ({
  line: doc.line,
  forYou: doc.forYou,
  after: doc.after,
  needs: doc.needs,
  voices: doc.voices,
  faq: doc.faq,
  off: doc.off,
  payWords: doc.payWords,
  ours: doc.ours,
  guide: { name: guide.name, role: guide.role, words: guide.words },
});

const OFF = {
  tiersEnabled: false,
  subscriptionEnabled: false,
  subscriptionPriceCents: null,
  oneOffEnabled: false,
  oneOffPriceCents: null,
};
const NO_MEDIA = {
  introVideoMediaId: null,
  previewVideoMediaId: null,
  guideVideoMediaId: null,
  guidePortraitMediaId: null,
  heroMediaId: null,
  signatureMediaId: null,
};

/** What today's builder can ask for, in an order in which each can be done. */
const asked = (
  page: string,
  course: string
): Record<string, () => Promise<unknown>> => ({
  save: () =>
    journey.saveJourneyPage(org, {
      id: page,
      title: 'From an old tab',
      slug: `old-tab-${page.slice(0, 8)}`,
      status: 'draft',
      sections: [],
    }),
  offer: () => journey.updateJourneyOffer(org, page, OFF),
  'landing page': () => journey.setJourneyFeatured(org, page, true),
  duplicate: () =>
    journey.duplicateJourneyPage(org, world.person('team'), page),
  media: () => journey.updateJourneySellMedia(org, page, NO_MEDIA),
  cover: () => journey.setCourseCoverImageKey(org, page, 'old/cover'),
  'cover to draw': () => journey.getCoverToDraw(org, page, 'old/cover'),
  'cover drawn': () =>
    journey.setCourseCoverEngraving(org, page, {
      coverImageKey: 'old/cover',
      word: 'word',
    }),
  'hero image': () => journey.setCourseHeroImageKey(org, page, 'old/hero'),
  signature: () => journey.setCourseSignatureImageKey(org, page, 'old/name'),
  stages: () =>
    journey.saveCurriculum(org, course, {
      stages: [
        {
          id: null,
          name: 'From an old tab',
          gloss: null,
          practices: [{ contentId: world.piece('free') }],
        },
      ],
    }),
  'guide picture': () =>
    journey.setPortalPicture(org, page, { for: 'guide' }, 'old/guide'),
  'stage picture': async () =>
    journey.setPortalPicture(
      org,
      page,
      { for: 'stage', stageId: await stageIn(course) },
      'old/stage'
    ),
  memberships: () => access.setTierAccess(org, course, [world.tierAll]),
  'before a cover, hero image or signature is stored': () =>
    journey.getCourseStillImageKeys(org, page),
  'before a picture is stored': () =>
    journey.getPortalPicture(org, page, { for: 'guide' }),
  'before a page’s image is stored': () =>
    journey.assertJourneyPageInOrg(org, page),
  delete: () => journey.deleteJourneyPage(org, page),
});

/** Each in turn, and what came of it. */
const answers = async (writes: ReturnType<typeof asked>) => {
  const came: Record<string, string> = {};
  for (const [name, write] of Object.entries(writes))
    came[name] = await write().then(
      () => 'done',
      (error) => error?.code ?? String(error)
    );
  return came;
};
const every = (writes: ReturnType<typeof asked>, answer: string) =>
  Object.fromEntries(Object.keys(writes).map((name) => [name, answer]));

const rows = async (courseId: string) => {
  const stages = await db
    .select()
    .from(courseStages)
    .where(eq(courseStages.courseId, courseId))
    .orderBy(asc(courseStages.id));
  return {
    stages,
    course: await db.select().from(courses).where(eq(courses.id, courseId)),
    pages: await db
      .select()
      .from(landingPages)
      .where(eq(landingPages.subjectId, courseId)),
    practices: await db
      .select()
      .from(stagePractices)
      .where(
        inArray(
          stagePractices.stageId,
          stages.map(({ id }) => id)
        )
      )
      .orderBy(asc(stagePractices.stageId), asc(stagePractices.contentId)),
    memberships: await db
      .select()
      .from(courseTierAccess)
      .where(eq(courseTierAccess.courseId, courseId))
      .orderBy(asc(courseTierAccess.tierId)),
  };
};

it('writes a portal that the maker never published, as before', async () => {
  const page = await journey.createJourney(org, world.person('team'), {
    title: 'Still in the builder',
    pageType: 'course',
  });
  const [made] = await db
    .select({ course: landingPages.subjectId })
    .from(landingPages)
    .where(eq(landingPages.id, page.id));
  const writes = asked(page.id, made?.course ?? '');
  expect(await answers(writes)).toEqual(every(writes, 'done'));
});

it('writes nothing of one that was published from the maker, and says where it is edited', async () => {
  await publish();
  const before = await rows(live);
  const page = await pageOf(live);
  const writes = asked(page, live);
  expect(await answers(writes)).toEqual(every(writes, 'PORTAL_IN_MAKER'));
  expect(await rows(live)).toEqual(before);

  const refused = await writes.save?.().catch((error) => error);
  expect(refused).toBeInstanceOf(PortalInMakerError);
  expect(refused).toMatchObject({
    statusCode: 409,
    message:
      'This portal is edited in the portal maker now. Open it there to change it.',
    context: { portalId: live },
  });
});

it('says whose it is as it is opened, so the builder is never drawn for it', async () => {
  const page = await pageOf(live);
  const opened = async () => [
    await journey.getJourneyForBuilder(org, page),
    await journey.getCourseCurriculumForEditor(org, live),
  ];
  for (const one of await opened()) expect(one).not.toHaveProperty('inMaker');
  await publish();
  for (const one of await opened())
    expect(one).toMatchObject({ inMaker: true });
});

it('says it in the studio’s list too, of that one and no other', async () => {
  const inMaker = async () =>
    (await journey.listJourneysForOrg(org)).flatMap((one) =>
      'inMaker' in one ? [one.id] : []
    );
  expect(await inMaker()).toEqual([]);
  await publish();
  expect(await inMaker()).toEqual([await pageOf(live)]);
});

it('refuses an old tab for that, not for being behind', async () => {
  const page = await pageOf(live);
  const tab = await journey.getJourneyForBuilder(org, page);
  if (!tab) throw new Error('no page');
  await publish();
  await expect(
    journey.saveJourneyPage(org, { ...tab, title: 'Mine' })
  ).rejects.toBeInstanceOf(PortalInMakerError);
});

it('writes nothing of it through a copy that shares the portal', async () => {
  const copy = await journey.duplicateJourneyPage(
    org,
    world.person('team'),
    await pageOf(live)
  );
  await publish();
  const before = await rows(live);
  const writes = asked(copy.id, live);
  expect(await answers(writes)).toEqual(every(writes, 'PORTAL_IN_MAKER'));
  expect(await rows(live)).toEqual(before);
});

it('tells another space nothing of it', async () => {
  await publish();
  await expect(
    access.setTierAccess(crypto.randomUUID(), live, [])
  ).rejects.toBeInstanceOf(NotFoundError);
});

it('waits for a first publish that is under way, and is refused then', async () => {
  const page = await pageOf(live);
  const { duplicate: _, ...writes } = asked(page, live);
  for (const [name, write] of Object.entries(writes)) {
    // Read before anything is stored: these don't write, and don't wait.
    if (name.startsWith('before') || name === 'cover to draw') continue;
    const came = await meanwhile(
      db,
      async (tx) => {
        await tx.execute(portalLock(live));
        await tx
          .update(courses)
          .set({ words: wordsOf(docOf()) })
          .where(eq(courses.id, live));
      },
      write
    );
    expect([name, came]).toEqual([name, expect.any(PortalInMakerError)]);
    await db.update(courses).set({ words: null }).where(eq(courses.id, live));
  }
}, 60_000);

it('and a publish take turns: neither waits for the other for ever', async () => {
  const page = await pageOf(live);
  const { delete: _, duplicate: __, ...writes } = asked(page, live);
  const came = await Promise.allSettled([
    publish(),
    ...Object.values(writes).map((write) => write()),
  ]);
  for (const one of came)
    if (one.status === 'rejected')
      // A cover that is no longer that one, or what the publish was made from.
      expect(
        one.reason instanceof ConflictError ||
          one.reason instanceof PortalInMakerError ||
          [404, 412].includes(one.reason?.statusCode)
      ).toBe(true);
}, 60_000);
