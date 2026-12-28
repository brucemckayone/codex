/**
 * A draft put live: what it writes, what stands in its way, two people at once,
 * and a publish that breaks half way. What a creator wrote has to come back to
 * the letter, and a publish that failed has to have changed nothing.
 */
import {
  brandingSettings,
  checkoutSessions,
  content,
  courseStages,
  courseSubscriptionPlans,
  courseSubscriptions,
  courses,
  courseTestimonials,
  courseTierAccess,
  entitlements,
  landingPages,
  mediaItems,
  organizationMemberships,
  organizations,
  platformSettings,
  portalAddresses,
  portalDrafts,
  stagePractices,
  stripeConnectAccounts,
  subscriptionTiers,
  users,
} from '@codex/database/schema';
import type { OrphanedFileService } from '@codex/image-processing';
import type { PurchaseService } from '@codex/purchase';
import type { PortalDoc } from '@codex/shared-types';
import {
  createTestContentInput,
  createTestOrganizationInput,
  setupTestDatabase,
  takeFirst,
  teardownTestDatabase,
} from '@codex/test-utils';
import {
  dropPlansOf,
  type Person,
  type Piece,
  type PortalReadersWorld,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { PortalNotPublishedError } from '../../../errors';
import { ContentAccessService } from '../../ContentAccessService';
import { CourseJourneyService } from '../../course-journey-service';
import { onOfferOrKeptBy } from '../../kept-practices';
import type { PlanPrices } from '../../portal-maker/plans';
import { asSeen } from '../../portal-maker/visitor';
import { resolveCourseFilm } from '../../sales-films';
import {
  canBePaid,
  dbWith,
  docOf,
  makerIs,
  makerOn,
  meanwhile,
  PICTURES,
  stageOf,
  stopsAt,
  type TestTx,
} from '../helpers/portal-maker';

const db = setupTestDatabase();
const recordForDraft = vi.fn(async () => undefined);
const orphanedFileService = {
  recordForDraft,
  waitOutDraft: async () => undefined,
} as unknown as OrphanedFileService;
const changed = vi.fn();
const maker = makerOn(db, {
  orphanedFileService,
  offers: { changed } as never,
});
const journey = new CourseJourneyService({
  db,
  environment: 'test',
  offers: undefined,
});
let world: PortalReadersWorld;
let me: string;
let live: string;

beforeEach(async () => {
  world = await portalReadersWorld(db, 'maker-publish');
  me = world.person('team');
  live = world.portal('live');
  await canBePaid(db, world.person('creator'), world.orgId);
  recordForDraft.mockClear();
  changed.mockClear();
}, 60_000);
afterEach(async () => {
  await db
    .delete(stripeConnectAccounts)
    .where(eq(stripeConnectAccounts.userId, world.person('creator')));
  await world.clear();
});
afterAll(teardownTestDatabase);

const open = (id = live) => maker.open(world.orgId, id, me, PICTURES);
const save = (doc: PortalDoc, rev = 0, id = live) =>
  maker.save(world.orgId, id, me, { rev, doc, changes: 1 });
/** As the maker does it: with what it was told when it opened the portal. */
const publish = async (rev: number, id = live, on = maker) =>
  wentLive(on, { rev, liveRev: (await open(id)).liveRev }, id);
/** Published, and opened after it. */
const wentLive = async (
  on: typeof maker,
  asked: { rev: number; liveRev: string },
  id = live
) => {
  const { notice } = await on.publish(world.orgId, id, me, asked);
  return { ...(await on.open(world.orgId, id, me, PICTURES)), notice };
};
const put = async (doc: PortalDoc, id = live) => {
  const { rev } = await save(doc, (await open(id)).rev, id);
  return publish(rev, id);
};

/** What the live portal is sold for, as it is. */
const asSold = () => ({
  once: 4000,
  monthly: 700,
  yearly: 7000,
  memberships: [world.tierAll, world.tierOther],
});
const stage = (name: string) => world.stage('live', name);
const plain = (over: Partial<PortalDoc> = {}) =>
  docOf({
    stages: [stageOf(stage('one'), [world.piece('paid')])],
    price: asSold(),
    ...over,
  });

/** Every row a publish can write. */
const rows = async (id = live) => {
  const stages = await db
    .select()
    .from(courseStages)
    .where(eq(courseStages.courseId, id))
    .orderBy(asc(courseStages.id));
  return {
    stages,
    course: await db.select().from(courses).where(eq(courses.id, id)),
    page: await db
      .select()
      .from(landingPages)
      .where(eq(landingPages.subjectId, id)),
    practices: await db
      .select()
      .from(stagePractices)
      .where(
        inArray(
          stagePractices.stageId,
          stages.map((s) => s.id)
        )
      )
      .orderBy(asc(stagePractices.stageId), asc(stagePractices.contentId)),
    memberships: await db
      .select()
      .from(courseTierAccess)
      .where(eq(courseTierAccess.courseId, id))
      .orderBy(asc(courseTierAccess.tierId)),
    draft: await db
      .select()
      .from(portalDrafts)
      .where(eq(portalDrafts.courseId, id)),
    addresses: await db
      .select()
      .from(portalAddresses)
      .where(eq(portalAddresses.courseId, id)),
    pieces: await db
      .select({ id: content.id, courseOnly: content.courseOnly })
      .from(content)
      .where(eq(content.organizationId, world.orgId))
      .orderBy(asc(content.id)),
  };
};
const practicesOf = async (stageId: string) =>
  (
    await db
      .select()
      .from(stagePractices)
      .where(eq(stagePractices.stageId, stageId))
      .orderBy(asc(stagePractices.sortOrder))
  )
    .map(({ contentId, retiredAt }) => [
      String(world.written(contentId)),
      retiredAt ? 'kept' : 'on offer',
    ])
    // Those on offer in their order, then the others, whose place says nothing.
    .sort(([a = '', how], [b = '', other]) =>
      how === other
        ? how === 'kept'
          ? a.localeCompare(b)
          : 0
        : how === 'kept'
          ? 1
          : -1
    );

/** All that a document can hold. */
const full = () =>
  docOf({
    title: 'Bone deeper',
    line: 'Ten nights by the river',
    forYou: 'You wake at four\nAnd nobody knows.',
    after: ['You sleep.', 'You stay.'],
    needs: 'A mat',
    guide: {
      name: 'Somebody',
      role: 'Guide',
      words: 'Come as you are.',
      picture: {
        key: `courses/${live}/guide/600x800-0f0f0f0f`,
        w: 600,
        h: 800,
      },
    },
    voices: [{ text: 'It held.', by: 'Ana, nurse' }],
    faq: [{ question: 'When?', answer: 'At night.' }],
    off: ['voices'],
    page: 'touch',
    choices: {
      today: {
        story: 'I began by the sea.',
        signs: ['You count.'],
        reel: world.id('media paid'),
        turn: false,
      },
      touch: {
        hand: {
          key: `landing-pages/${world.id('page live')}/images/${world.id('image')}`,
          w: 900,
          h: 600,
        },
      },
    },
    cover: {
      key: `courses/${live}/cover/1200x800-0f0f0f0f`,
      w: 1200,
      h: 800,
      drawn: 'mono-0f0f0f0f',
    },
    film: world.id('media free'),
    searchWords: { title: 'Bone', line: 'For search' },
    stages: [
      stageOf(stage('two'), [world.piece('only'), world.piece('team')], {
        name: 'Second first',
        gloss: 'Under',
        about: 'A longer text',
        picture: {
          key: `course-stages/${stage('two')}/picture/800x600-0f0f0f0f`,
          w: 800,
          h: 600,
        },
      }),
      {
        ...stageOf(world.id('new stage'), []),
        practices: [
          { content: world.piece('paid'), tryIt: true },
          { content: world.piece('inNoPortal'), tryIt: false },
        ],
      },
    ],
    price: asSold(),
    payWords: {
      ways: {
        purchase: { name: 'All of it', line: 'Once', points: ['A map'] },
      },
      best: 'purchase',
      note: 'Leave whenever you like',
    },
    ours: ['A sentence of ours'],
    oldWords: [{ part: 'button', title: false, text: 'Come in' }],
  });

describe('what is published', () => {
  it('is the draft, to the letter, and nothing waits any more', async () => {
    const before = await open();
    const doc = full();
    const { rev } = await save(doc);
    const went = await publish(rev);
    expect(went.live).toEqual(doc);
    expect(went).toMatchObject({
      id: live,
      state: 'live',
      pageUp: true,
      slug: before.slug,
      rev: rev + 1,
      draft: null,
      from: 'maker',
      oldPage: null,
      notice: null,
      plansReady: false,
    });
    expect(went.liveRev).not.toBe(before.liveRev);
    // What it is opened with afterwards is the same.
    expect(await open()).toEqual({ ...went, notice: undefined });
  });

  it('is given to visitors without what is for its creator, or left off', async () => {
    await db
      .update(landingPages)
      .set({
        sections: [
          { id: 'a', type: 'text', props: { body: 'Of its old page' } },
        ] as never,
      })
      .where(eq(landingPages.id, world.id('page live')));
    await db.insert(courseTestimonials).values({
      courseId: live,
      quote: 'An old voice',
      authorName: 'O',
      sortOrder: 0,
    });
    await db
      .update(courses)
      .set({ kicker: 'An old label' })
      .where(eq(courses.id, live));
    const pages = () =>
      Promise.all([
        journey.getCoursePage(world.orgId, world.slug('portal-live'), PICTURES),
        journey.getCoursePagePreview(
          world.orgId,
          world.slug('portal-live'),
          PICTURES
        ),
      ]);
    for (const page of await pages()) {
      expect(page).not.toHaveProperty('maker');
      expect(JSON.stringify(page)).toContain('Of its old page');
    }
    const doc = full();
    await put(doc);
    // Written since, and not published: nobody's but its makers'.
    await save(plain({ line: 'Still being written' }), (await open()).rev);
    for (const seen of await pages()) {
      expect(seen?.maker?.doc).toEqual(asSeen(doc, false));
      expect(seen?.maker?.pictures).toMatchObject({
        [`courses/${live}/cover/1200x800-0f0f0f0f`]: `${PICTURES}/courses/${live}/cover/1200x800-0f0f0f0f/md.webp`,
      });
      const all = JSON.stringify(seen);
      for (const word of [
        'Come in',
        'It held.',
        'Of its old page',
        'An old voice',
        'An old label',
        'Still being written',
        'images/',
        me,
      ])
        expect(all, word).not.toContain(word);
      expect(seen?.course).toMatchObject({
        title: 'Bone deeper',
        lede: 'Ten nights by the river',
      });
      expect(seen?.page.seo).toMatchObject({ title: 'Bone' });
      expect(seen?.stages.map(({ name }) => name)).toEqual([
        'Second first',
        'First',
      ]);
    }
  });

  it('is given as the page of a space that draws its own shows it', async () => {
    await db
      .update(organizations)
      .set({ slug: 'of-blood-and-bones' })
      .where(eq(organizations.id, world.orgId));
    await db.insert(platformSettings).values({ organizationId: world.orgId });
    await db.insert(brandingSettings).values({
      organizationId: world.orgId,
      tokenOverrides: JSON.stringify({ 'org-look': 'drawn' }),
    });
    await put(full());
    const seen = await journey.getCoursePage(
      world.orgId,
      world.slug('portal-live'),
      PICTURES
    );
    expect(Object.keys(seen?.maker?.doc.choices ?? {})).toEqual(['touch']);
    expect(JSON.stringify(seen)).not.toContain('I began by the sea.');
  });

  it('serves no reel that its creator switched off', async () => {
    const reel = world.id('media paid');
    const served = async (choices: PortalDoc['choices']) => {
      await put(plain({ choices }));
      return (await rows()).course[0]?.previewVideoMediaId;
    };
    expect(await served({ today: { reel } })).toBe(reel);
    expect(await served({ today: { reel, reelOn: false } })).toBeNull();
    // It is kept for when it is switched on again.
    expect((await open()).live?.choices.today?.reel).toBe(reel);
  });

  it('serves nothing of whoever leads it, once they are left off', async () => {
    const film = world.id('media paid');
    await db
      .update(courses)
      .set({
        guideVideoMediaId: film,
        guide: { name: 'Mo', portraitMediaId: film },
        signatureImageKey: `courses/${live}/signature/400x100-0a0a0a0a`,
      })
      .where(eq(courses.id, live));
    await db
      .update(mediaItems)
      .set({
        hlsPreviewKey: 'p.m3u8',
        hlsMasterPlaylistKey: 'm.m3u8',
        thumbnailKey: 't.webp',
        durationSeconds: 60,
        mediaType: 'video',
        status: 'ready',
      })
      .where(eq(mediaItems.id, film));
    const guide = {
      ...docOf().guide,
      name: 'Mo',
      picture: {
        key: `courses/${live}/guide/800x800-0b0b0b0b`,
        w: 800,
        h: 800,
      },
    };
    const served = async () => {
      const all = await journey.getCourseSellPreview(live, PICTURES);
      const film = await resolveCourseFilm(db, {
        organizationId: world.orgId,
        courseId: live,
        film: 'guide',
      });
      return {
        there: [
          all?.guidePictureUrl,
          all?.guidePortraitUrl,
          all?.guideClip,
          all?.signatureUrl,
        ].map((one) => (typeof one === 'object' && one ? 'clip' : typeof one)),
        film: film.ok || film.reason,
      };
    };
    const all = ['string', 'string', 'clip', 'string'];
    await put(plain({ guide }));
    // The film is of a piece that is paid for, so no more than its start plays.
    expect(await served()).toEqual({ there: all, film: 'paid-use' });
    await put(plain({ guide, off: ['guide'] }));
    expect(await served()).toEqual({
      there: ['object', 'object', 'object', 'object'],
      film: 'empty-slot',
    });
    // Kept, for when they are put back.
    await put(plain({ guide }));
    expect((await served()).there).toEqual(all);
  });

  it('is there for whatever still finds a portal by its old page', async () => {
    const [page] = (await rows()).page;
    const publishedAt = new Date('2026-03-01T10:00:00Z');
    await db.update(courses).set({ publishedAt }).where(eq(courses.id, live));
    await db
      .update(landingPages)
      .set({
        sections: [{ id: 'a', type: 'text', props: { body: 'Old' } }] as never,
        seo: { shareImageId: 'kept' },
      })
      .where(eq(landingPages.id, page?.id ?? ''));
    await put(plain({ searchWords: { title: 'Bone', line: '' } }));
    expect((await rows()).page[0]).toMatchObject({
      title: 'Bone deep',
      slug: page?.slug,
      publishedAt: page?.publishedAt,
      // Never touched: it is all there is of what the maker has no place for.
      sections: [{ props: { body: 'Old' } }],
      seo: { shareImageId: 'kept', title: 'Bone' },
      offer: {
        tiersEnabled: true,
        subscriptionEnabled: true,
        subscriptionPriceCents: 700,
        oneOffEnabled: true,
        oneOffPriceCents: 4000,
      },
    });
    expect((await rows()).course[0]).toMatchObject({
      oldPageId: page?.id,
      onFront: false,
      publishedAt,
    });
  });

  it('can be a portal nobody has ever seen', async () => {
    // Whoever makes it is paid for it.
    await canBePaid(db, me, world.orgId);
    const { id, slug } = await maker.make(world.orgId, me, {
      title: 'Bone deep',
    });
    const doc = docOf({
      stages: [stageOf(world.id('new stage'), [world.piece('paid')])],
      price: { ...asSold(), monthly: null, yearly: null },
    });
    const went = await put(doc, id);
    expect(went).toMatchObject({ state: 'live', slug, live: doc });
    const { course, page, addresses } = await rows(id);
    expect(course[0]).toMatchObject({ status: 'published', slug });
    expect(course[0]?.publishedAt).toBeInstanceOf(Date);
    expect(page[0]?.publishedAt).toBeInstanceOf(Date);
    // Its address is public from now on, so it is this portal's.
    expect(addresses.map((address) => address.slug)).toEqual([slug]);
    await db
      .delete(stripeConnectAccounts)
      .where(eq(stripeConnectAccounts.userId, me));
    await db.delete(landingPages).where(eq(landingPages.subjectId, id));
    await db.delete(courses).where(eq(courses.id, id));
  });

  it('names nobody who was left off in a list either', async () => {
    const led = async () => {
      const all = await journey.listPublishedCourses(world.orgId, PICTURES);
      return all.find(({ id }) => id === live)?.guideName;
    };
    const guide = { ...docOf().guide, name: 'Mo', words: 'Come in.' };
    await put(plain({ guide }));
    expect(await led()).toBe('Mo');
    await put(plain({ guide, off: ['guide'] }));
    expect(await led()).toBeFalsy();
    expect((await open()).live?.guide).toEqual(guide);
  });

  it('keeps the first picture of a copy, which is the first one’s', async () => {
    const heroImageKey = `courses/${live}/hero/1600x900-0e0e0e0e`;
    await db.update(courses).set({ heroImageKey }).where(eq(courses.id, live));
    const { id: page } = await journey.duplicateJourneyPage(
      world.orgId,
      world.person('creator'),
      world.id('page live')
    );
    const firstPicture = { key: heroImageKey, w: 1600, h: 900 };
    const { rev } = await save(
      plain({
        firstPicture,
        title: 'A copy',
        stages: [stageOf(crypto.randomUUID(), [world.piece('paid')])],
        price: { once: 4000, monthly: null, yearly: null, memberships: [] },
      }),
      0,
      page
    );
    const copy = await open(page);
    await publish(rev, copy.id);
    expect((await open(copy.id)).live?.firstPicture).toEqual(firstPicture);
  });

  it('keeps a picture that no upload to a portal made, where it is shown already', async () => {
    const of = (name: string) => `${me}/media-thumbnails/${name}`;
    await db
      .update(courses)
      .set({
        coverImageKey: of('cover'),
        heroImageKey: of('first'),
        guidePictureKey: of('guide'),
      })
      .where(eq(courses.id, live));
    await db
      .update(courseStages)
      .set({ pictureKey: of('stage') })
      .where(eq(courseStages.id, stage('one')));
    const picture = (name: string) => ({ key: of(name), w: null, h: null });
    const shown = {
      cover: { ...picture('cover'), drawn: null },
      firstPicture: picture('first'),
      guide: { ...docOf().guide, picture: picture('guide') },
    };
    const stages = (id: string) => [
      stageOf(id, [world.piece('paid')], { picture: picture('stage') }),
    ];
    const went = await put(plain({ ...shown, stages: stages(stage('one')) }));
    expect(went.live).toMatchObject(shown);
    // A copy of it names the same ones.
    const copy = await maker.make(world.orgId, world.person('creator'), {
      doc: plain({
        ...shown,
        stages: stages(crypto.randomUUID()),
        price: { once: 4000, monthly: null, yearly: null, memberships: [] },
      }),
    });
    const copied = await publish(copy.rev, copy.id);
    expect(copied.live).toMatchObject(shown);
    // None is let go of that isn't a portal's: the library uses it still.
    recordForDraft.mockClear();
    await put(plain());
    expect(JSON.stringify(recordForDraft.mock.calls)).not.toContain(
      'media-thumbnails'
    );
  });

  it('keeps a copy’s picture of a stage that only a draft had, once that is gone', async () => {
    const drafted = world.id('new stage');
    const picture = {
      key: `course-stages/${drafted}/picture/9x6-0f0f0f0f`,
      w: 9,
      h: 6,
    };
    const { rev } = await save(
      plain({ stages: [stageOf(drafted, [world.piece('paid')], { picture })] })
    );
    const copy = await maker.make(world.orgId, world.person('creator'), {
      doc: plain({
        stages: [
          stageOf(crypto.randomUUID(), [world.piece('paid')], { picture }),
        ],
        price: { once: 4000, monthly: null, yearly: null, memberships: [] },
      }),
    });
    await maker.discard(world.orgId, live, me, rev, PICTURES);
    const went = await publish(copy.rev, copy.id);
    expect(went.live?.stages[0]?.picture).toEqual(picture);
    // It is this space's from now on, whoever else has such a stage by then.
    const other = await anotherSpace();
    try {
      await db.insert(courseStages).values({
        id: drafted,
        courseId: other.portal,
        name: 'Taken',
        sortOrder: 1,
        pictureKey: picture.key,
      });
      const again = { ...(went.live as PortalDoc), line: 'Again' };
      expect((await put(again, copy.id)).live).toEqual(again);
    } finally {
      await other.clear();
    }
  });

  it('has what it is offered for looked at again', async () => {
    const { rev } = await save(plain());
    changed.mockClear();
    await publish(rev);
    expect(changed.mock.calls).toEqual([[[live]]]);
  });

  it('puts one that was off sale back on', async () => {
    await maker.sale(world.orgId, live, false);
    expect(await put(plain())).toMatchObject({ state: 'live' });
    expect((await rows()).course[0]).toMatchObject({
      status: 'published',
      saleEndedAt: null,
    });
  });

  it('clears the clip with the film, and the first picture with its name', async () => {
    const heroImageKey = `courses/${live}/hero/1600x900-0f0f0f0f`;
    await db
      .update(courses)
      .set({ heroImageKey, heroMediaId: world.id('media only') })
      .where(eq(courses.id, live));
    const firstPicture = { key: heroImageKey, w: 1600, h: 900 };
    await put(plain({ firstPicture, film: world.id('media free') }));
    expect((await rows()).course[0]).toMatchObject({
      heroImageKey,
      heroMediaId: world.id('media only'),
    });
    await put(plain());
    expect((await rows()).course[0]).toMatchObject({
      heroImageKey: null,
      heroMediaId: null,
    });
  });
});

describe('the path', () => {
  it('keeps what was taken out for those who were in before', async () => {
    const [one, two] = [stage('one'), stage('two')];
    await put(plain({ stages: [stageOf(one, [world.piece('paid')])] }));
    expect(await practicesOf(one)).toEqual([
      ['<piece paid>', 'on offer'],
      ['<piece free>', 'kept'],
      ['<piece members>', 'kept'],
      ['<piece written>', 'kept'],
    ]);
    const stages = (await rows()).stages;
    expect(stages.find(({ id }) => id === two)).toMatchObject({
      deletedAt: null,
      retiredAt: expect.any(Date),
    });
    const has = async (person: 'bought' | 'nobody') =>
      (
        await db
          .select({ id: stagePractices.contentId })
          .from(stagePractices)
          .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
          .where(
            and(
              eq(courseStages.courseId, live),
              onOfferOrKeptBy(world.person(person))
            )
          )
      ).length;
    expect(await has('nobody')).toBe(1);
    expect(await has('bought')).toBeGreaterThan(8);

    // Put back, they are the same ones.
    await put(
      plain({
        stages: [
          stageOf(two, [world.piece('only')]),
          stageOf(one, [world.piece('written'), world.piece('paid')]),
        ],
      })
    );
    expect(await practicesOf(one)).toEqual([
      ['<piece written>', 'on offer'],
      ['<piece paid>', 'on offer'],
      ['<piece free>', 'kept'],
      ['<piece members>', 'kept'],
    ]);
    const again = (await rows()).stages;
    expect(again.find(({ id }) => id === two)).toMatchObject({
      retiredAt: null,
      sortOrder: 0,
    });
    expect(again.find(({ id }) => id === one)?.sortOrder).toBe(1);
  });

  it('shows a practice once that was moved to another stage', async () => {
    const [one, two] = [stage('one'), stage('two')];
    await put(
      plain({
        stages: [
          stageOf(one, [world.piece('paid')]),
          stageOf(two, [world.piece('free')]),
        ],
      })
    );
    const seen = await db
      .select({ stage: stagePractices.stageId })
      .from(stagePractices)
      .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
      .where(
        and(
          eq(courseStages.courseId, live),
          eq(stagePractices.contentId, world.piece('free')),
          onOfferOrKeptBy(world.person('bought'))
        )
      );
    expect(seen).toEqual([{ stage: two }]);
  });

  it('counts a practice that stands twice in a stage once, in its first place', async () => {
    const [paid, only] = [world.piece('paid'), world.piece('only')];
    await put(plain({ stages: [stageOf(stage('one'), [paid, only, paid])] }));
    expect((await practicesOf(stage('one'))).slice(0, 2)).toContainEqual([
      '<piece paid>',
      'on offer',
    ]);
    const { live: said } = await open();
    expect(said?.stages[0]?.practices.map((p) => p.content)).toEqual([
      paid,
      only,
    ]);
  });

  it('closes a free piece it takes in, and opens one it lets go of', async () => {
    const closed = async (name: 'free' | 'paid' | 'inNoPortal') =>
      (
        await db
          .select({ only: content.courseOnly })
          .from(content)
          .where(eq(content.id, world.piece(name)))
      )[0]?.only;
    await db
      .update(content)
      .set({ courseOnly: true })
      .where(eq(content.id, world.piece('paid')));
    // Nobody else holds it, so it is this portal's to let go of.
    await db
      .delete(stagePractices)
      .where(
        and(
          eq(stagePractices.contentId, world.piece('paid')),
          inArray(stagePractices.stageId, [
            world.stage('second', 'one'),
            world.stage('takenDown', 'one'),
            world.stage('neverOut', 'one'),
          ])
        )
      );
    await put(
      plain({ stages: [stageOf(stage('one'), [world.piece('free')])] })
    );
    expect(await closed('free')).toBe(true);
    expect(await closed('paid')).toBe(false);
  });
});

describe('the memberships that open it', () => {
  it('are dated when they are taken off, and keep their day when they stay', async () => {
    const before = (await rows()).memberships;
    await put(plain({ price: { ...asSold(), memberships: [world.tierAll] } }));
    const after = (await rows()).memberships;
    const of = (all: typeof after, tier: string) =>
      all.find(({ tierId }) => tierId === tier);
    expect(of(after, world.tierAll)).toEqual(of(before, world.tierAll));
    expect(of(after, world.tierOther)?.removedAt).toBeInstanceOf(Date);
    await put(plain());
    expect(of((await rows()).memberships, world.tierOther)).toEqual(
      of(before, world.tierOther)
    );
  });

  it('are only this space’s', async () => {
    const other = await anotherSpace();
    try {
      await put(
        plain({
          price: { ...asSold(), memberships: [world.tierAll, other.tier] },
        })
      );
      const ticked = (await rows()).memberships.filter((m) => !m.removedAt);
      expect(ticked.map(({ tierId }) => tierId)).toEqual([world.tierAll]);
    } finally {
      await other.clear();
    }
  });
});

/** Somebody else's space, with one thing of each kind. */
async function anotherSpace() {
  const id = (name: string) => world.id(`elsewhere ${name}`);
  const [orgId, creatorId] = [id('space'), id('person')];
  const clear = async () => {
    await db.delete(landingPages).where(eq(landingPages.organizationId, orgId));
    await db.delete(courses).where(eq(courses.organizationId, orgId));
    await db.delete(content).where(eq(content.organizationId, orgId));
    await db.delete(mediaItems).where(eq(mediaItems.creatorId, creatorId));
    await db
      .delete(subscriptionTiers)
      .where(eq(subscriptionTiers.organizationId, orgId));
    await db.delete(organizations).where(eq(organizations.id, orgId));
    await db.delete(users).where(eq(users.id, creatorId));
  };
  // Left behind by a run that was stopped.
  await clear();
  await db
    .insert(users)
    .values({ id: creatorId, name: 'E', email: 'elsewhere@publish.test' });
  await db
    .insert(organizations)
    .values({ id: orgId, name: 'Elsewhere', slug: world.slug('elsewhere') });
  await db.insert(mediaItems).values({
    id: id('film'),
    creatorId,
    title: 'Elsewhere',
    mediaType: 'video',
    status: 'ready',
    r2Key: 'elsewhere',
    hlsMasterPlaylistKey: 'elsewhere/master.m3u8',
    hlsPreviewKey: 'elsewhere/preview.m3u8',
    thumbnailKey: 'elsewhere/thumb',
    durationSeconds: 60,
  });
  await db.insert(content).values({
    id: id('piece'),
    creatorId,
    organizationId: orgId,
    title: 'Elsewhere',
    slug: world.slug('elsewhere-piece'),
    contentType: 'written',
    status: 'published',
    publishedAt: new Date(),
  });
  await db.insert(courses).values({
    id: id('portal'),
    organizationId: orgId,
    creatorId,
    slug: 'elsewhere',
    title: 'Elsewhere',
  });
  await db.insert(courseStages).values({
    id: id('stage'),
    courseId: id('portal'),
    name: 'Elsewhere',
    sortOrder: 0,
  });
  await db.insert(landingPages).values({
    id: id('page'),
    organizationId: orgId,
    creatorId,
    pageType: 'course',
    slug: 'elsewhere',
    title: 'Elsewhere',
  });
  await db.insert(subscriptionTiers).values({
    id: id('tier'),
    organizationId: orgId,
    name: 'Elsewhere',
    sortOrder: 1,
    priceMonthly: 500,
    priceAnnual: 5000,
  });
  return {
    piece: id('piece'),
    film: id('film'),
    tier: id('tier'),
    stage: id('stage'),
    portal: id('portal'),
    page: id('page'),
    clear,
  };
}

describe('what stands in the way', () => {
  /** Refused, and every row as it was. */
  const refuses = async (doc: PortalDoc) => {
    const { rev } = await save(doc);
    const before = await rows();
    const refused = await publish(rev).catch((error) => error);
    expect(await rows()).toEqual(before);
    expect(recordForDraft).not.toHaveBeenCalled();
    return refused;
  };

  it.each<[string, () => Partial<PortalDoc>, string[]]>([
    ['no name', () => ({ title: ' ' }), ['name']],
    ['nothing in it', () => ({ stages: [] }), ['practice']],
    [
      'nothing in it that is out',
      () => ({ stages: [stageOf(stage('one'), [world.piece('draft')])] }),
      ['practice'],
    ],
    [
      'a piece that was deleted',
      () => ({
        stages: [
          stageOf(stage('one'), [world.piece('paid'), world.piece('gone')]),
        ],
      }),
      ['gone:<piece gone>'],
    ],
    [
      'a year without a month',
      () => ({ price: { ...asSold(), monthly: null } }),
      ['price'],
    ],
    [
      'another price a month',
      () => ({ price: { ...asSold(), monthly: 600 } }),
      ['plan'],
    ],
    [
      'another price a year',
      () => ({ price: { ...asSold(), yearly: 6000 } }),
      ['plan'],
    ],
    [
      'no price a month any more',
      () => ({ price: { ...asSold(), monthly: null, yearly: null } }),
      ['plan'],
    ],
  ])('%s', async (_, over, needs) => {
    const refused = await refuses(plain(over()));
    expect(refused).toMatchObject({ statusCode: 422 });
    expect(world.written(refused.context.needs)).toEqual(needs);
  });

  it('nobody who can be paid', async () => {
    await db
      .update(stripeConnectAccounts)
      .set({ payoutsEnabled: false })
      .where(eq(stripeConnectAccounts.userId, world.person('creator')));
    expect((await refuses(plain())).context).toEqual({ needs: ['payouts'] });
  });

  /** While whoever made the portals of this world is on the team of another. */
  const inAnotherSpace = async (work: () => Promise<void>) => {
    const other = takeFirst(
      await db
        .insert(organizations)
        .values(createTestOrganizationInput())
        .returning()
    );
    await db.insert(organizationMemberships).values({
      organizationId: other.id,
      userId: world.person('creator'),
      role: 'creator',
      status: 'active',
    });
    await work().finally(() =>
      db.delete(organizations).where(eq(organizations.id, other.id))
    );
  };

  describe('whoever made it has left the space', () => {
    /** Theirs, which nobody has seen yet. */
    const theirs = () =>
      maker.make(world.orgId, world.person('creator'), {
        doc: plain({
          stages: [stageOf(crypto.randomUUID(), [world.piece('paid')])],
          price: { ...asSold(), monthly: null, yearly: null },
        }),
      });
    const LEFT = { statusCode: 422, context: { needs: ['maker_left'] } };

    it('and nothing is written', async () => {
      const { id, rev } = await theirs();
      await makerIs(db, world, { status: 'inactive' });
      const before = await rows(id);
      await expect(publish(rev, id)).rejects.toMatchObject(LEFT);
      expect(await rows(id)).toEqual(before);
    });

    it('and came back only to pay for a membership', async () => {
      const { id, rev } = await theirs();
      await makerIs(db, world, { status: 'active', role: 'subscriber' });
      await expect(publish(rev, id)).rejects.toMatchObject(LEFT);
    });

    it('and is on the team of another one', async () => {
      const { id, rev } = await theirs();
      await makerIs(db, world, { status: 'inactive' });
      await inAnotherSpace(async () => {
        await expect(publish(rev, id)).rejects.toMatchObject(LEFT);
      });
    });

    it('at that very moment', async () => {
      const { id, rev } = await theirs();
      const { liveRev } = await open(id);
      expect(
        await meanwhile(
          db,
          (tx) => makerIs(tx, world, { status: 'inactive' }),
          () => maker.publish(world.orgId, id, me, { rev, liveRev })
        )
      ).toMatchObject(LEFT);
    });

    it('and was taken on again: then it goes', async () => {
      const { id, rev } = await theirs();
      await makerIs(db, world, { status: 'inactive' });
      await makerIs(db, world, { status: 'active', role: 'admin' });
      expect((await publish(rev, id)).state).toBe('live');
    });
  });

  describe('a piece whose own creator has left the space', () => {
    /** What `withdrawCatalogueOnDeparture` (@codex/organization) does. */
    const creatorLeaves = async (
      place: Parameters<typeof makerIs>[2] = { status: 'inactive' }
    ) => {
      await makerIs(db, world, place);
      await db
        .update(content)
        .set({ status: 'archived', offSaleAt: new Date() })
        .where(
          and(
            eq(content.organizationId, world.orgId),
            eq(content.creatorId, world.person('creator')),
            eq(content.status, 'published')
          )
        );
    };
    /** A piece of somebody who is still here. */
    const mine = async () =>
      takeFirst(
        await db
          .insert(content)
          .values(
            createTestContentInput(me, {
              organizationId: world.orgId,
              status: 'published',
              publishedAt: new Date(),
            })
          )
          .returning()
      ).id;
    const access = new ContentAccessService({
      db,
      environment: 'test',
      r2: { generateSignedUrl: vi.fn(), getObjectText: vi.fn() },
      contentApiBaseUrl: 'https://api.revelations.studio',
      hlsTokenSecret: 'test-worker-shared-secret',
      purchaseService: {
        verifyPurchase: vi.fn(async () => false),
      } as unknown as PurchaseService,
    });

    const LEFT_PAID = () => `left:${world.piece('paid')}`;
    /** Another portal of mine, with that piece and one of mine. */
    const withTheirs = () =>
      mine().then((own) =>
        maker.make(world.orgId, me, {
          doc: plain({
            stages: [stageOf(crypto.randomUUID(), [world.piece('paid'), own])],
            price: { ...asSold(), monthly: null, yearly: null },
          }),
        })
      );
    const buys = (courseId: string) =>
      db.insert(entitlements).values({
        userId: world.person('nobody'),
        courseId,
        organizationId: world.orgId,
        source: 'course_purchase',
      });
    const has = (person: Person, piece: Piece) =>
      access.canView(world.person(person), world.piece(piece));

    beforeEach(() => canBePaid(db, me, world.orgId));
    afterEach(() =>
      db
        .delete(stripeConnectAccounts)
        .where(eq(stripeConnectAccounts.userId, me))
    );

    it('goes on sale nowhere else: nobody pays another for it', async () => {
      await creatorLeaves();
      const { id, rev } = await withTheirs();
      await expect(publish(rev, id)).rejects.toMatchObject({
        statusCode: 422,
        context: { needs: [`left:${world.piece('paid')}`] },
      });
      // Said before anybody presses, and the chooser has only what can go in.
      const opened = await open(id);
      const left = Object.entries(opened.pieces).filter(([, it]) => it.left);
      expect(left.map(([piece]) => piece)).toEqual([world.piece('paid')]);
      const { items } = await maker.pieces(
        world.orgId,
        { page: 1, limit: 100, unused: false },
        PICTURES
      );
      expect(items.map((item) => item.id)).not.toContain(world.piece('paid'));
      expect(items).toHaveLength(1);
      // Left out, the rest goes on sale, and has nothing of theirs.
      const [stage] = opened.draft?.stages ?? [];
      const without = {
        ...plain(opened.draft ?? {}),
        stages: [
          {
            ...stageOf(stage?.id ?? ''),
            practices: (stage?.practices ?? []).slice(1),
          },
        ],
      };
      const saved = await save(without, opened.rev, id);
      expect((await publish(saved.rev, id)).state).toBe('live');
      await buys(id);
      expect(await has('nobody', 'paid')).toBe(false);
    });

    it('nor when they come back to pay, or are on the team of another', async () => {
      await creatorLeaves({ status: 'active', role: 'subscriber' });
      const { id, rev } = await withTheirs();
      await expect(publish(rev, id)).rejects.toMatchObject({
        context: { needs: [LEFT_PAID()] },
      });
      await creatorLeaves();
      await inAnotherSpace(async () => {
        await expect(publish(rev, id)).rejects.toMatchObject({
          context: { needs: [LEFT_PAID()] },
        });
      });
    });

    /** What the maker's list says that it needs. */
    const needsInList = async (portal: string) => {
      const { items } = await maker.list(
        world.orgId,
        { page: 1, limit: 100 },
        PICTURES
      );
      return items.find((item) => item.id === portal)?.needs;
    };
    /** One of this world's portals is mine, whoever made its pieces. */
    const isMine = async (portal: string) => {
      await db
        .update(courses)
        .set({ creatorId: me })
        .where(eq(courses.id, portal));
      await db
        .update(landingPages)
        .set({ creatorId: me })
        .where(eq(landingPages.subjectId, portal));
    };

    it('stays in one of today’s builder that is live with it', async () => {
      await isMine(live);
      await creatorLeaves();
      expect((await open()).pieces[world.piece('paid')]?.left).toBe(false);
      expect(await needsInList(live)).not.toContain(LEFT_PAID());
      // Sold once: its owner, who has left too, is paid for a month's price.
      await dropPlansOf(db, [live]);
      const { rev } = await save(
        plain({
          stages: [stageOf(stage('one'), [world.piece('paid'), await mine()])],
          price: { ...asSold(), monthly: null, yearly: null },
        })
      );
      expect((await publish(rev)).state).toBe('live');
    });

    it('is no part of one that was never live, though it holds it', async () => {
      const never = world.portal('neverOut');
      await isMine(never);
      await db
        .update(landingPages)
        .set({ publishedAt: null })
        .where(eq(landingPages.subjectId, never));
      await creatorLeaves();
      const opened = await open(never);
      expect(opened.pieces[world.piece('paid')]?.left).toBe(true);
      expect(await needsInList(never)).toContain(LEFT_PAID());
      const { rev } = await save(
        plain({
          stages: [
            stageOf(world.stage('neverOut', 'one'), [world.piece('paid')]),
          ],
          price: { ...asSold(), monthly: null, yearly: null },
        }),
        opened.rev,
        never
      );
      await expect(publish(rev, never)).rejects.toMatchObject({
        context: { needs: expect.arrayContaining([LEFT_PAID()]) },
      });
    });

    it('goes where it is still theirs to give', async () => {
      const { id, rev } = await withTheirs();
      expect((await publish(rev, id)).state).toBe('live');
    });

    it('stays where it was on offer, for who is in and who comes', async () => {
      // A portal of mine that has it, before they leave.
      const { id, rev } = await withTheirs();
      const { draft } = await open(id);
      await publish(rev, id);
      await creatorLeaves();
      const opened = await open(id);
      expect(opened.pieces[world.piece('paid')]?.left).toBe(false);
      const next = plain({ ...draft, title: 'Another name' });
      const saved = await save(next, opened.rev, id);
      expect((await publish(saved.rev, id)).state).toBe('live');
      await buys(id);
      expect(await has('nobody', 'paid')).toBe(true);
    });

    it('can’t be put back once it was taken out', async () => {
      const { id, rev } = await withTheirs();
      const { draft } = await open(id);
      if (!draft) throw new Error('nothing was written');
      await publish(rev, id);
      const less = {
        ...draft,
        stages: draft.stages.map((it) => ({
          ...it,
          practices: it.practices.slice(1),
        })),
      };
      const taken = await save(less, (await open(id)).rev, id);
      await publish(taken.rev, id);
      await creatorLeaves();
      const back = await save(draft, (await open(id)).rev, id);
      await expect(publish(back.rev, id)).rejects.toMatchObject({
        context: { needs: [`left:${world.piece('paid')}`] },
      });
    });

    it('is kept by everybody who has the first portal', async () => {
      const before = await Promise.all([
        has('bought', 'paid'),
        has('member', 'paid'),
      ]);
      expect(before).toEqual([true, true]);
      await creatorLeaves();
      const { id, rev } = await withTheirs();
      await publish(rev, id).catch(() => undefined);
      expect(await has('bought', 'paid')).toBe(true);
      expect(await has('monthly', 'paid')).toBe(true);
    });
  });

  it('a film that was deleted, wherever it is asked for', async () => {
    await db
      .update(mediaItems)
      .set({ deletedAt: new Date() })
      .where(eq(mediaItems.id, world.id('media free')));
    const film = world.id('media free');
    for (const over of [{ film }, { choices: { today: { reel: film } } }]) {
      const { rev } = await save(plain(over), (await open()).rev);
      await expect(publish(rev)).rejects.toMatchObject({
        context: { needs: [`gone:${film}`] },
      });
    }
  });

  /** One nobody has seen: what it names is in no live portal of its own. */
  const unseen = async (over: Partial<PortalDoc>) => {
    const { id, rev } = await maker.make(world.orgId, world.person('creator'), {
      doc: plain({
        stages: [stageOf(crypto.randomUUID(), [world.piece('paid')])],
        price: { once: 4000, monthly: null, yearly: null, memberships: [] },
        ...over,
      }),
    });
    const { liveRev } = await open(id);
    return () => maker.publish(world.orgId, id, me, { rev, liveRev });
  };

  it.each<[string, () => string, (tx: TestTx, id: string) => Promise<unknown>]>(
    [
      [
        'piece',
        () => world.piece('paid'),
        (tx, id) =>
          tx
            .update(content)
            .set({ deletedAt: new Date() })
            .where(eq(content.id, id)),
      ],
      [
        'film',
        () => world.id('media free'),
        async (tx, id) => {
          // As the library does it: it holds the film, then asks what uses it.
          await tx
            .select({ id: mediaItems.id })
            .from(mediaItems)
            .where(eq(mediaItems.id, id))
            .for('update');
          await tx
            .update(mediaItems)
            .set({ deletedAt: new Date() })
            .where(eq(mediaItems.id, id));
        },
      ],
    ]
  )('a %s that is deleted at that moment', async (_, which, drop) => {
    const press = await unseen({ film: world.id('media free') });
    const came = await meanwhile(db, (tx) => drop(tx, which()), press);
    expect(came).toMatchObject({
      statusCode: 422,
      context: { needs: expect.arrayContaining([`gone:${which()}`]) },
    });
  });

  it('its only membership, when that is deleted at that moment', async () => {
    const press = await unseen({
      price: {
        once: null,
        monthly: null,
        yearly: null,
        memberships: [world.tierAll],
      },
    });
    const came = await meanwhile(
      db,
      (tx) =>
        tx
          .update(subscriptionTiers)
          .set({ deletedAt: new Date() })
          .where(eq(subscriptionTiers.id, world.tierAll)),
      press
    );
    expect(came).toMatchObject({
      statusCode: 422,
      context: { needs: ['way_in'] },
    });
  });

  it('anything of another space', async () => {
    const other = await anotherSpace();
    try {
      const picture = (key: string) => ({ key, w: null, h: null });
      const theirs = `${other.portal}/media-thumbnails/one`;
      const theirStage = `${other.portal}/media-thumbnails/two`;
      const at = '9x6-0f0f0f0f';
      // Of a stage nobody has any more, and a copy shows it.
      const lost = world.id('elsewhere lost');
      const shown = `course-stages/${lost}/picture/${at}`;
      await db.insert(courseStages).values(
        [theirStage, shown].map((pictureKey, before) => ({
          courseId: other.portal,
          name: 'Elsewhere',
          sortOrder: before + 1,
          pictureKey,
        }))
      );
      await db
        .update(courses)
        .set({ coverImageKey: theirs })
        .where(eq(courses.id, other.portal));
      const gone = (id: string) => ({ statusCode: 422, needs: [`gone:${id}`] });
      const failure = { statusCode: 400, needs: undefined };
      const tries: [
        Partial<PortalDoc>,
        { statusCode: number; needs?: string[] },
      ][] = [
        [
          {
            stages: [stageOf(stage('one'), [world.piece('paid'), other.piece])],
          },
          gone(other.piece),
        ],
        [{ film: other.film }, gone(other.film)],
        [{ choices: { today: { reel: other.film } } }, gone(other.film)],
        [
          {
            cover: {
              ...picture(`courses/${other.portal}/cover/${at}`),
              drawn: null,
            },
          },
          failure,
        ],
        [
          { firstPicture: picture(`courses/${other.portal}/hero/${at}`) },
          failure,
        ],
        [
          {
            guide: {
              ...docOf().guide,
              picture: picture(`courses/${other.portal}/guide/${at}`),
            },
          },
          failure,
        ],
        [
          {
            stages: [
              stageOf(stage('one'), [world.piece('paid')], {
                picture: picture(`course-stages/${other.stage}/picture/${at}`),
              }),
            ],
          },
          failure,
        ],
        // The same picture, by a key that only begins as one of ours.
        [
          {
            cover: {
              ...picture(
                `courses/${live}/cover/../../../courses/${other.portal}/cover/${at}`
              ),
              drawn: null,
            },
          },
          failure,
        ],
        ...[theirStage, shown, shown.replace(at, `./${at}`)].map(
          (key): [Partial<PortalDoc>, { statusCode: number }] => [
            {
              stages: [
                stageOf(stage('one'), [world.piece('paid')], {
                  picture: picture(key),
                }),
              ],
            },
            failure,
          ]
        ),
        [
          {
            choices: {
              touch: {
                hand: picture(
                  `landing-pages/${other.page}/images/${world.id('image')}`
                ),
              },
            },
          },
          failure,
        ],
        [{ choices: { touch: { hand: picture('anything/at/all') } } }, failure],
        [{ cover: { ...picture(theirs), drawn: null } }, failure],
      ];
      const before = { ...(await rows()), draft: null };
      for (const [over, refusal] of tries) {
        const { rev } = await save(plain(over), (await open()).rev);
        const refused = await publish(rev).catch((error) => error);
        expect(
          { statusCode: refused.statusCode, needs: refused.context?.needs },
          JSON.stringify(over)
        ).toEqual(refusal);
        expect({ ...(await rows()), draft: null }).toEqual(before);
      }
      // Nor once this space has a stage by the id it is named after.
      const taken = (over: Partial<PortalDoc['stages'][number]>) =>
        plain({ stages: [stageOf(lost, [world.piece('paid')], over)] });
      expect((await put(taken({}))).state).toBe('live');
      await expect(
        put(taken({ picture: picture(shown) }))
      ).rejects.toMatchObject({ statusCode: 400 });
      // The only way in is another space's membership: that is none.
      await dropPlansOf(db, [live]);
      const { rev } = await save(
        plain({
          price: {
            once: null,
            monthly: null,
            yearly: null,
            memberships: [other.tier],
          },
        }),
        (await open()).rev
      );
      await expect(publish(rev)).rejects.toMatchObject({
        context: { needs: ['way_in'] },
      });
    } finally {
      await other.clear();
    }
  });

  it('a stage that became another portal’s since it was saved', async () => {
    const id = world.id('new stage');
    const { rev } = await save(
      plain({ stages: [stageOf(id, [world.piece('paid')])] })
    );
    await db.insert(courseStages).values({
      id,
      courseId: world.portal('second'),
      name: 'Taken',
      sortOrder: 5,
    });
    await expect(publish(rev)).rejects.toMatchObject({ statusCode: 400 });
    expect((await practicesOf(id)).length).toBe(0);
  });

  it('the same stage twice', async () => {
    const same = stageOf(stage('one'), [world.piece('paid')]);
    expect(await refuses(plain({ stages: [same, same] }))).toMatchObject({
      statusCode: 400,
    });
  });

  it('another public page of the same portal', async () => {
    const { rev } = await save(plain());
    const id = world.id('another public page');
    await db.insert(landingPages).values({
      id,
      organizationId: world.orgId,
      creatorId: me,
      pageType: 'course',
      subjectType: 'course',
      subjectId: live,
      slug: 'another-public-page',
      title: 'Another page',
      status: 'published',
      publishedAt: new Date(),
      createdAt: new Date(Date.now() + 60_000),
    });
    // Neither could be taken off sale after it.
    await expect(publish(rev)).rejects.toMatchObject({
      statusCode: 409,
      message: expect.stringContaining('Another page'),
    });
    await db
      .update(landingPages)
      .set({ status: 'draft' })
      .where(eq(landingPages.id, id));
    expect((await publish(rev)).from).toBe('maker');
  });

  it('nothing to publish', async () => {
    await expect(publish(0)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('a creator who has left', async () => {
    const id = world.portal('creatorLeft');
    const { rev } = await save(
      docOf({
        stages: [
          stageOf(world.stage('creatorLeft', 'one'), [world.piece('members')]),
        ],
        price: { ...asSold(), once: 4003 },
      }),
      0,
      id
    );
    await expect(publish(rev, id)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('another space, which has no such portal', async () => {
    const { rev } = await save(plain());
    await expect(
      maker.publish(world.id('elsewhere'), live, me, {
        rev,
        liveRev: (await open()).liveRev,
      })
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('two people', () => {
  it('press the same twice: it is live, and once', async () => {
    const { rev } = await save(plain());
    const { liveRev } = await open();
    const press = () => wentLive(maker, { rev, liveRev });
    const first = await press();
    const before = await rows();
    // Later as well, with what was live when it was first pressed.
    expect(await press()).toEqual(first);
    expect(await rows()).toEqual(before);
    // And when somebody has begun to write again since.
    await save(plain({ line: 'Again' }), first.rev);
    expect(await press()).toMatchObject({
      state: 'live',
      draft: { line: 'Again' },
      live: { line: '' },
    });
  });

  it('press the same at one moment: the second waits, and it is live', async () => {
    const { rev } = await save(plain());
    const { liveRev } = await open();
    const press = () => wentLive(maker, { rev, liveRev });
    const second = await meanwhile(
      db,
      (tx) =>
        makerOn(
          dbWith(db, (work) => work(tx)),
          { orphanedFileService }
        ).publish(world.orgId, live, me, { rev, liveRev }),
      press
    );
    expect(second).toMatchObject({ state: 'live', rev: rev + 1, draft: null });
    expect((await rows()).draft[0]?.rev).toBe(rev + 1);
  });

  it('are told who published, and who only saved', async () => {
    const { rev } = await save(plain());
    await save(plain({ line: 'Newer' }), rev);
    const told = (did: string, now: number) => ({
      statusCode: 412,
      context: { rev: now, did, by: 'team', at: expect.any(String) },
    });
    await expect(publish(rev)).rejects.toMatchObject(told('saved', rev + 1));
    await publish(rev + 1);
    await expect(save(plain(), rev + 1)).rejects.toMatchObject(
      told('published', rev + 2)
    );
    await save(plain({ line: 'Again' }), rev + 2);
    await maker.discard(world.orgId, live, me, rev + 3, PICTURES);
    await expect(save(plain(), rev + 3)).rejects.toMatchObject(
      told('discarded', rev + 4)
    );
  });

  it.each<[string, () => Promise<unknown>]>([
    [
      'the page',
      () =>
        db
          .update(landingPages)
          .set({ sections: [{ id: 'a', type: 'faq', props: {} }] as never })
          .where(eq(landingPages.id, world.id('page live'))),
    ],
    [
      'its name',
      () =>
        db
          .update(landingPages)
          .set({ title: 'Renamed' })
          .where(eq(landingPages.id, world.id('page live'))),
    ],
    [
      'a stage',
      () =>
        db
          .update(courseStages)
          .set({ gloss: 'Other words' })
          .where(eq(courseStages.id, stage('two'))),
    ],
    [
      'a practice',
      () =>
        db
          .delete(stagePractices)
          .where(eq(stagePractices.stageId, stage('two'))),
    ],
    [
      'the price',
      () =>
        db.update(courses).set({ priceCents: 1 }).where(eq(courses.id, live)),
    ],
    [
      'the cover',
      () =>
        db
          .update(courses)
          .set({ coverImageKey: 'courses/x/cover' })
          .where(eq(courses.id, live)),
    ],
    [
      'a membership',
      () =>
        db
          .delete(courseTierAccess)
          .where(eq(courseTierAccess.tierId, world.tierOther)),
    ],
  ])('one changed %s in today’s builder meanwhile, and the other is told', async (_, change) => {
    const { rev } = await save(plain());
    const { liveRev } = await open();
    await change();
    const before = await rows();
    const now = (await open()).liveRev;
    expect(now).not.toBe(liveRev);
    await expect(wentLive(maker, { rev, liveRev })).rejects.toMatchObject({
      statusCode: 412,
      context: { liveRev: now },
    });
    expect(await rows()).toEqual(before);
  });

  it('nothing but a change makes another mark: not a save, not a name nobody has seen', async () => {
    const { liveRev } = await open();
    const { rev } = await save(plain({ title: 'Another' }));
    expect((await open()).liveRev).toBe(liveRev);
    expect(rev).toBe(1);
    const never = world.portal('neverOut');
    const mark = (await open(never)).liveRev;
    await save(docOf({ title: 'Named here' }), 0, never);
    expect((await open(never)).liveRev).toBe(mark);
  });

  it('made in today’s builder and never filled is published as it was opened', async () => {
    const { id: page } = await journey.createJourney(
      world.orgId,
      world.person('creator'),
      { title: 'New', pageType: 'course' }
    );
    const { id, liveRev } = await open(page);
    const { rev } = await save(
      plain({
        stages: [stageOf(crypto.randomUUID(), [world.piece('paid')])],
        price: { once: 4000, monthly: null, yearly: null, memberships: [] },
      }),
      0,
      id
    );
    expect(await open(id)).toMatchObject({ liveRev, oldPage: null });
    // Somebody fills it in today's builder all the same, and nothing shows it.
    const other = crypto.randomUUID();
    await db.insert(courseStages).values({
      id: other,
      courseId: id,
      name: 'From the builder',
      sortOrder: 0,
    });
    await expect(
      maker.publish(world.orgId, id, me, { rev, liveRev })
    ).rejects.toMatchObject({ statusCode: 412 });
    await db.delete(courseStages).where(eq(courseStages.id, other));
    await maker.publish(world.orgId, id, me, { rev, liveRev });
    expect((await open(id)).state).toBe('live');
  });

  it('taken off sale since it was opened is told before it is put back on', async () => {
    for (const first of [true, false]) {
      const { rev } = await save(plain(), (await open()).rev);
      const { liveRev } = await open();
      const sold = await maker.sale(world.orgId, live, false);
      expect(sold.liveRev).not.toBe(liveRev);
      await expect(
        maker.publish(world.orgId, live, me, { rev, liveRev })
      ).rejects.toMatchObject({
        statusCode: 412,
        context: { liveRev: sold.liveRev },
      });
      expect((await open()).state).toBe('off');
      // Whoever took it off, or was told, goes on from there.
      await maker.publish(world.orgId, live, me, {
        rev,
        liveRev: sold.liveRev,
      });
      expect(await open(), `first: ${first}`).toMatchObject({
        state: 'live',
        from: 'maker',
      });
    }
  });

  it('holds its pieces in one order, also those it lets go of', async () => {
    const [low = '', high = ''] = [
      world.piece('paid'),
      world.piece('only'),
    ].sort();
    await put(plain({ stages: [stageOf(stage('one'), [low, high])] }));
    const { rev } = await save(
      plain({ stages: [stageOf(stage('one'), [high])] }),
      (await open()).rev
    );
    const { liveRev } = await open();
    const hold = (tx: TestTx, id: string) =>
      tx
        .select({ id: content.id })
        .from(content)
        .where(eq(content.id, id))
        .for('no key update');
    // Somebody who holds the first and then wants the second, as everybody does.
    let over = false;
    const came = await meanwhile(
      db,
      (tx) => hold(tx, low),
      () =>
        maker.publish(world.orgId, live, me, { rev, liveRev }).finally(() => {
          over = true;
        }),
      async (tx) => {
        expect(over).toBe(false);
        await hold(tx, high);
      }
    );
    expect(came).toEqual({ notice: null });
  });

  it('a second page gets its mark with the save that makes it a portal', async () => {
    const { id } = await journey.duplicateJourneyPage(
      world.orgId,
      me,
      world.id('page live')
    );
    const saved = await save(docOf(), 0, id);
    expect(saved.liveRev).toBe((await open(id)).liveRev);
    expect(await save(docOf(), saved.rev, id)).not.toHaveProperty('liveRev');
    await db.delete(landingPages).where(eq(landingPages.id, id));
    await db.delete(courses).where(eq(courses.id, id));
  });
});

describe('a publish that breaks', () => {
  it('at any of its writes has changed nothing, and says so', async () => {
    const { rev } = await save(full());
    const { liveRev } = await open();
    const before = await rows();
    let stops = 0;
    for (let n = 1; ; n++) {
      const count = { writes: 0 };
      const went = await wentLive(
        makerOn(stopsAt(db, n, count), { orphanedFileService }),
        { rev, liveRev }
      ).catch((error) => error);
      if (count.writes < n) {
        expect(went).toMatchObject({ state: 'live' });
        break;
      }
      stops += 1;
      expect(went).toBeInstanceOf(PortalNotPublishedError);
      expect(went).toMatchObject({
        statusCode: 503,
        code: 'PORTAL_NOT_PUBLISHED',
      });
      expect(await rows(), `stopped at ${n}`).toEqual(before);
      expect(recordForDraft).not.toHaveBeenCalled();
    }
    // Stages, practices, the course, its memberships, the page, the draft.
    expect(stops).toBeGreaterThan(10);
  }, 60_000);

  /** Its first answer is lost: with the work done, or with none of it. */
  const losesAnswer = (done: boolean, then?: () => never) => {
    let calls = 0;
    return dbWith(db, async (work) => {
      calls += 1;
      if (calls > 1) return then ? then() : db.transaction(work as never);
      if (done) await db.transaction(work as never);
      else
        await db
          .transaction(async (tx) => {
            await work(tx);
            throw new Error('rolled back');
          })
          .catch(() => undefined);
      throw new Error('the line went dead');
    });
  };

  it('after it was written is live, and what comes after is done', async () => {
    const cover = { key: `courses/${live}/cover/9x6-0f0f0f0f`, w: 9, h: 6 };
    await db
      .update(courses)
      .set({ coverImageKey: cover.key })
      .where(eq(courses.id, live));
    const { rev } = await save(plain());
    const { liveRev } = await open();
    const went = await wentLive(
      makerOn(losesAnswer(true), { orphanedFileService }),
      { rev, liveRev }
    );
    expect(went).toMatchObject({ state: 'live', rev: rev + 1 });
    expect(recordForDraft).toHaveBeenCalledTimes(1);
  });

  it('before it was written is not, and says that nothing was', async () => {
    const { rev } = await save(plain());
    const { liveRev } = await open();
    await expect(
      wentLive(makerOn(losesAnswer(false), { orphanedFileService }), {
        rev,
        liveRev,
      })
    ).rejects.toBeInstanceOf(PortalNotPublishedError);
    expect((await open()).draft).not.toBeNull();
  });

  it('where nobody can tell doesn’t say that nothing happened', async () => {
    const { rev } = await save(plain());
    const { liveRev } = await open();
    const dead = () => {
      throw new Error('still dead');
    };
    const error = await makerOn(losesAnswer(true, dead), {
      orphanedFileService,
    })
      .publish(world.orgId, live, me, { rev, liveRev })
      .catch((cause) => cause);
    expect(error).toMatchObject({ statusCode: 500 });
    expect(error).not.toBeInstanceOf(PortalNotPublishedError);
  });
});

describe('the pictures it lets go of', () => {
  it('wait a week, but for those of a stage that somebody keeps', async () => {
    const key = (name: string) => `courses/${live}/${name}/9x6-0f0f0f0f`;
    const ofStage = (id: string) => `course-stages/${id}/picture/9x6-0f0f0f0f`;
    await db
      .update(courses)
      .set({
        coverImageKey: key('cover'),
        coverEngraving: 'mono-0f0f0f0f',
        heroImageKey: key('hero'),
        guidePictureKey: key('guide'),
      })
      .where(eq(courses.id, live));
    for (const name of ['one', 'two'])
      await db
        .update(courseStages)
        .set({ pictureKey: ofStage(stage(name)) })
        .where(eq(courseStages.id, stage(name)));
    // Keeps the guide's, drops its own cover, and takes the second stage out.
    await put(
      plain({
        guide: {
          ...docOf().guide,
          name: 'S',
          picture: { key: key('guide'), w: 9, h: 6 },
        },
      })
    );
    const files = (
      recordForDraft.mock.calls as unknown as [{ r2Key: string }[]][]
    ).flatMap(([given]) => given.map(({ r2Key }) => r2Key));
    const folders = new Set(files.map((file) => file.replace(/\/[^/]+$/, '')));
    expect([...folders].sort()).toEqual(
      [key('cover'), key('hero'), ofStage(stage('one'))].sort()
    );
    expect(files.some((file) => file.includes('mono-0f0f0f0f'))).toBe(true);
  });
});

/** Whoever sells by the month, in this test alone. */
function standIn(over: Partial<PlanPrices<string>> = {}) {
  const did: string[] = [];
  const plans: PlanPrices<string> = {
    add: async ({ key, now, next }) => {
      const both = (of: typeof now) => `${of.monthly}/${of.yearly}`;
      did.push(`add ${both(now)} ${both(next)} ${world.written(key)}`);
      return 'price-1';
    },
    write: async (_tx, _change, added) => {
      did.push(`write ${added}`);
      return null;
    },
    ...over,
  };
  return { did, on: makerOn(db, { orphanedFileService, plans }) };
}

/**
 * In the portal `live` somebody pays by the month, 7 a month or 70 a year, and
 * nobody by the year.
 */
describe('a monthly and a yearly price, once somebody can set them', () => {
  const priced = (over: Partial<PortalDoc['price']> = {}) =>
    plain({ price: { ...asSold(), ...over } });
  const NONE = { monthly: null, yearly: null };
  const theirs = () => eq(courseSubscriptions.courseId, live);
  const payBy = (billingInterval: 'month' | 'year') =>
    db.update(courseSubscriptions).set({ billingInterval }).where(theirs());
  const nobodyPays = () =>
    db
      .update(courseSubscriptions)
      .set({ status: 'cancelled', endedAt: new Date() })
      .where(theirs());
  const plan = (set: Partial<typeof courseSubscriptionPlans.$inferInsert>) =>
    db
      .update(courseSubscriptionPlans)
      .set(set)
      .where(eq(courseSubscriptionPlans.courseId, live));
  /** Published, or what stands in its way, and what was done for its prices. */
  const goes = async (doc: PortalDoc) => {
    const { did, on } = standIn();
    const { rev } = await save(doc, (await open()).rev);
    const needs = await publish(rev, live, on).then(
      () => [],
      ({ context }) => context.needs
    );
    return { needs, did: did.map((line) => line.split(' ')[0]) };
  };
  const GOES = { needs: [], did: ['add', 'write'] };
  const HELD = { needs: ['plan'], did: [] };

  it('are added first and written with the rest, and nothing is put away', async () => {
    const { did, on } = standIn();
    const { rev } = await save(priced({ yearly: 8000 }));
    const went = await publish(rev, live, on);
    expect(did).toEqual([
      `add 700/7000 700/8000 <portal live>/${rev}`,
      'write price-1',
    ]);
    expect(went).toMatchObject({ notice: null, plansReady: true });
  });

  it('are not asked for where they stay, or where the publish is refused', async () => {
    expect(await goes(priced())).toEqual({ needs: [], did: [] });
    expect(await goes({ ...priced({ yearly: 8000 }), title: '' })).toEqual({
      needs: ['name'],
      did: [],
    });
  });

  it('can be another only by the interval that nobody pays', async () => {
    expect(await goes(priced({ monthly: 800 }))).toEqual(HELD);
    expect(await goes(priced({ monthly: 600 }))).toEqual(HELD);
    await payBy('year');
    expect(await goes(priced({ yearly: 8000 }))).toEqual(HELD);
    expect(await goes(priced({ monthly: 800 }))).toEqual(GOES);
  });

  it.each([
    'past_due',
    'paused',
    'cancelling',
  ])('are held by somebody whose plan is %s as well', async (status) => {
    await db.update(courseSubscriptions).set({ status }).where(theirs());
    expect(await goes(priced({ monthly: 800 }))).toEqual(HELD);
  });

  it('are held by nobody who has stopped paying', async () => {
    await nobodyPays();
    expect(await goes(priced({ monthly: 800, yearly: 8000 }))).toEqual(GOES);
  });

  it('can be taken away from people who pay, and put back as they were', async () => {
    expect(await goes(priced(NONE))).toEqual(GOES);
    await plan({ isActive: false });
    expect(await goes(priced({ monthly: 800 }))).toEqual(HELD);
    expect(await goes(priced())).toEqual(GOES);
  });

  it('are asked about again once they are added: somebody may have begun to pay', async () => {
    await nobodyPays();
    const { did, on } = standIn({
      add: async () => {
        await db
          .update(courseSubscriptions)
          .set({ status: 'active', endedAt: null })
          .where(theirs());
        return 'price-1';
      },
    });
    const { rev } = await save(priced({ monthly: 800 }));
    const before = await rows();
    await expect(publish(rev, live, on)).rejects.toMatchObject({
      context: { needs: ['plan'] },
    });
    expect(did).toEqual([]);
    expect(await rows()).toEqual(before);
  });

  it('wait for somebody who begins to pay at that moment', async () => {
    const [mine] = await db
      .select()
      .from(courseSubscriptions)
      .where(and(theirs(), eq(courseSubscriptions.status, 'active')));
    if (!mine) throw new Error('nobody pays in this world');
    await db.delete(courseSubscriptions).where(theirs());
    const { on } = standIn();
    const { rev } = await save(priced({ monthly: 800 }));
    const { liveRev } = await open();
    expect(
      await meanwhile(
        db,
        (tx) => tx.insert(courseSubscriptions).values(mine),
        () => on.publish(world.orgId, live, me, { rev, liveRev })
      )
    ).toMatchObject({ context: { needs: ['plan'] } });
  });

  it.each<[string, Partial<PlanPrices<string>>, string[]]>([
    [
      'added',
      {
        add: async () => {
          throw new Error('no answer');
        },
      },
      [],
    ],
    [
      'written',
      {
        write: async () => {
          throw new Error('no row');
        },
      },
      ['add'],
    ],
  ])('that can’t be %s publish nothing', async (_, over, done) => {
    const { did, on } = standIn(over);
    const { rev } = await save(priced({ yearly: 8000 }));
    const before = await rows();
    await expect(publish(rev, live, on)).rejects.toBeInstanceOf(
      PortalNotPublishedError
    );
    expect(await rows()).toEqual(before);
    expect(did.map((line) => line.split(' ')[0])).toEqual(done);
  });

  describe('while somebody is at the checkout', () => {
    const BUSY = { needs: ['plan_checkout'], did: [] };
    type Checkout = Partial<typeof checkoutSessions.$inferInsert>;
    const noneOpen = () =>
      db
        .delete(checkoutSessions)
        .where(eq(checkoutSessions.customerId, world.person('nobody')));
    const pays = async (minutes: number, over: Checkout = {}) => {
      await noneOpen();
      await db.insert(checkoutSessions).values({
        customerId: world.person('nobody'),
        courseId: live,
        kind: 'subscription',
        stripePriceId: 'old-month',
        amountCents: 700,
        expiresAt: new Date(Date.now() + minutes * 60_000),
        ...over,
      });
    };
    beforeEach(async () => {
      await nobodyPays();
      await plan({
        stripePriceMonthlyId: 'old-month',
        stripePriceAnnualId: 'old-year',
      });
    });
    afterEach(() => noneOpen());

    it('with the old price, there is no other, for as long as that can take', async () => {
      for (const minutes of [20, -20]) {
        await pays(minutes);
        expect(await goes(priced({ monthly: 800 }))).toEqual(BUSY);
      }
      await pays(-45);
      expect(await goes(priced({ monthly: 800 }))).toEqual(GOES);
    });

    it.each<[string, Checkout]>([
      ['with the other interval', { stripePriceId: 'old-year' }],
      ['that was given up', { status: 'expired' }],
      ['that is paid', { status: 'completed' }],
    ])('%s, it goes', async (_, over) => {
      await pays(20, over);
      expect(await goes(priced({ monthly: 800 }))).toEqual(GOES);
    });

    it('of another portal, or of this one once, it goes', async () => {
      await pays(20, { courseId: world.portal('second') });
      expect(await goes(priced({ monthly: 800 }))).toEqual(GOES);
      await pays(20, { kind: 'purchase', stripePriceId: null });
      expect(await goes(priced({ yearly: 8000 }))).toEqual(GOES);
    });

    it('it can be taken away, and only then not be another', async () => {
      await pays(20);
      expect(await goes(priced(NONE))).toEqual(GOES);
      await plan({ isActive: false });
      expect(await goes(priced({ monthly: 800 }))).toEqual(BUSY);
      expect(await goes(priced())).toEqual(GOES);
    });

    it('it is said once nothing else is wanting', async () => {
      await pays(20);
      expect(await goes({ ...priced({ monthly: 800 }), title: '' })).toEqual({
        needs: ['name'],
        did: [],
      });
    });
  });
});
