/**
 * A practice taken out of a portal is gone for anybody new, and kept by those
 * whose right to the portal is older (`kept-practices.ts`). Every reader of a
 * portal's practice list is held here to the side it is on: what is on offer,
 * or what somebody keeps.
 *
 * In the portal `live`, on the 12th: the practice `paid` was taken out, and
 * the whole stage `two` with all it holds.
 */
import { takeOffCourses } from '@codex/database';
import {
  categories,
  contentCategories,
  courseEnrollments,
  courseStages,
  courseSubscriptions,
  courses,
  courseTierAccess,
  entitlements,
  membershipMoves,
  stagePractices,
  subscriptions,
} from '@codex/database/schema';
import type { PurchaseService } from '@codex/purchase';
import {
  setupTestDatabase,
  takeFirst,
  teardownTestDatabase,
} from '@codex/test-utils';
import {
  dropPlansOf,
  type Person,
  type Piece,
  PORTALS,
  type PortalReadersWorld,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { and, desc, eq, inArray } from 'drizzle-orm';
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { ContentAccessService } from '../../ContentAccessService';
import { resolveDisputePause } from '../../content-access/access-decision';
import { CourseAccessService } from '../../course-access-service';
import { CourseJourneyService } from '../../course-journey-service';
import { courseEarnsMoney } from '../../course-payouts';
import { PlanAccessService } from '../../plan-access-service';
import { touchPortalActivity } from '../../portal-activity';

const day = (n: number) => new Date(Date.UTC(2026, 0, n, 12));
const TAKEN_OUT = day(12);

/** Their right to the portal began before the 12th. */
const EARLY = [
  'bought',
  'boughtAndMember',
  'finished',
  // By the month since the 1st; the grant itself is of the 15th, as after a
  // failed payment that was made good.
  'monthly',
  // A member since the 1st, of a membership nobody wrote a day down for.
  'member',
] as const satisfies readonly Person[];
/** They can enter it now, and it began for them on the 15th. */
const LATE = [
  'given',
  // Joined on the 15th.
  'memberNotIn',
  // A member since the 1st, of a membership that opens this portal since then.
  'memberOfOther',
] as const satisfies readonly Person[];
/** They can't enter it at all. */
const OUTSIDE = [
  'nobody',
  'follower',
  'boughtRefunded',
  'monthlyRanOut',
  'monthlyDisputed',
  'memberEnded',
  'memberDisputed',
] as const satisfies readonly Person[];

const db = setupTestDatabase();
const config = { db, environment: 'test' };
const purchaseService = {
  verifyPurchase: async () => false,
} as unknown as PurchaseService;
const journey = new CourseJourneyService({ ...config, offers: undefined });
const offers = new CourseAccessService({ ...config, offers: undefined });
const plans = new PlanAccessService({ ...config, offers: undefined });
const access = new ContentAccessService({
  ...config,
  r2: { generateSignedUrl: vi.fn(), getObjectText: vi.fn() },
  contentApiBaseUrl: 'https://api.test',
  hlsTokenSecret: 'test-worker-shared-secret',
  purchaseService,
});

let world: PortalReadersWorld;
let live: string;

/** Who of these a question is answered yes for. */
async function who(
  names: readonly Person[],
  ask: (userId: string) => Promise<boolean>
): Promise<Person[]> {
  const yes: Person[] = [];
  for (const name of names) {
    if (await ask(world.person(name))) yes.push(name);
  }
  return yes;
}
const everybody = [...EARLY, ...LATE, ...OUTSIDE];

beforeEach(async () => {
  world = await portalReadersWorld(db, 'taken-out');
  live = world.portal('live');
  const { person, stage, piece } = world;
  // Each piece in this portal alone, so that no other opens it.
  await db.delete(stagePractices).where(
    inArray(
      stagePractices.stageId,
      db
        .select({ id: courseStages.id })
        .from(courseStages)
        .where(
          inArray(
            courseStages.courseId,
            PORTALS.filter((name) => name !== 'live').map(world.portal)
          )
        )
    )
  );
  await db
    .update(entitlements)
    .set({ grantedAt: day(15) })
    .where(
      and(
        inArray(entitlements.userId, [person('given'), person('monthly')]),
        eq(entitlements.courseId, live)
      )
    );
  await db
    .update(subscriptions)
    .set({ createdAt: day(15) })
    .where(eq(subscriptions.userId, person('memberNotIn')));
  await db
    .update(courseTierAccess)
    .set({ createdAt: null })
    .where(
      and(
        eq(courseTierAccess.courseId, live),
        eq(courseTierAccess.tierId, world.tierAll)
      )
    );
  await db
    .update(courseTierAccess)
    .set({ createdAt: day(15) })
    .where(
      and(
        eq(courseTierAccess.courseId, live),
        eq(courseTierAccess.tierId, world.tierOther)
      )
    );
  await db
    .update(stagePractices)
    .set({ retiredAt: TAKEN_OUT })
    .where(
      and(
        eq(stagePractices.stageId, stage('live', 'one')),
        eq(stagePractices.contentId, piece('paid'))
      )
    );
  await db
    .update(courseStages)
    .set({ retiredAt: TAKEN_OUT })
    .where(eq(courseStages.id, stage('live', 'two')));
}, 60_000);
afterEach(() => world.clear());
afterAll(teardownTestDatabase);

describe('kept by those whose right is older', () => {
  it('opens for them, and for nobody else', async () => {
    expect(
      await who([...LATE], (me) => access.canEnterCourse(me, live))
    ).toEqual(LATE);
    const opens = (name: Piece) =>
      who(everybody, (me) => access.canView(me, world.piece(name)));
    expect(await opens('paid')).toEqual(EARLY);
    expect(await opens('only')).toEqual(EARLY);
    // Any member opens what is for followers, in a portal or not; the ones
    // who hold this portal alone do so only by the older right.
    expect(await opens('followers')).toEqual([
      ...EARLY,
      'memberNotIn',
      'memberOfOther',
      'follower',
    ]);
    // What stayed is open to all of them, as ever.
    expect(
      await who(everybody, (me) =>
        access.canView(me, world.piece('inTwoPortals'))
      )
    ).toEqual([...EARLY, ...LATE]);
  });

  it('is closed to them too once their right has ended', async () => {
    const me = world.person('bought');
    await db
      .update(entitlements)
      .set({ revokedAt: day(20) })
      .where(eq(entitlements.userId, me));
    expect(await access.canView(me, world.piece('only'))).toBe(false);
    expect(await access.canView(me, world.piece('inTwoPortals'))).toBe(false);
  });

  it('plays in the portal’s own player, for a real buyer', async () => {
    const plays = (name: Piece) =>
      who([...EARLY, ...LATE], async (me) => {
        const found = await journey.getInCoursePractice(
          me,
          live,
          world.slug(name)
        );
        return found?.practice.contentId === world.piece(name);
      });
    expect(await plays('paid')).toEqual(EARLY);
    expect(await plays('only')).toEqual(EARLY);
    expect(await plays('free')).toEqual([...EARLY, ...LATE]);
  });

  it('stands apart in the portal, outside the path', async () => {
    const inside = async (name: Person) => {
      const seen = await journey.getCourseDashboard(world.person(name), live);
      const names = (
        stages: typeof seen extends null
          ? never
          : NonNullable<typeof seen>['stages'] | undefined
      ) =>
        stages?.map(({ name: stage, practices }) => [
          stage,
          practices.map(({ title }) => title),
        ]);
      return { path: names(seen?.stages), kept: names(seen?.kept) };
    };
    const path = [
      ['Stage one', ['piece free', 'piece members', 'piece written']],
      ['Stage three', ['piece withdrawn', 'piece inTwoPortals', 'piece free']],
    ];
    expect(await inside('bought')).toEqual({
      path,
      kept: [
        ['Stage one', ['piece paid']],
        [
          'Stage two',
          ['piece followers', 'piece team', 'piece only', 'piece recording'],
        ],
      ],
    });
    expect(await inside('given')).toEqual({ path, kept: undefined });
    const late = await journey.getCourseDashboard(world.person('given'), live);
    expect(late && 'kept' in late).toBe(false);
  });

  it('stays in their library, with the portal it is from', async () => {
    const library = async (name: Person, piece: Piece) =>
      (
        await access.listUserLibrary(world.person(name), {
          page: 1,
          limit: 100,
          filter: 'all',
          sortBy: 'title',
          contentType: 'all',
          accessType: 'all',
          search: '',
        })
      ).items.find((item) => item.content.id === world.piece(piece));
    const portals = async (name: Person, piece: Piece) =>
      (await library(name, piece))?.journeys?.map(({ title }) => title);

    // Followers-only, and neither of them follows: it is there by the portal.
    expect(await portals('bought', 'followers')).toEqual(['portal live']);
    expect(await library('given', 'followers')).toBeUndefined();
    // Bought by themselves: theirs, and one is no longer said to be from the
    // portal it was taken out of.
    expect(await portals('boughtPieces', 'inTwoPortals')).toEqual([
      'portal live',
    ]);
    expect(await library('boughtPieces', 'paid')).toBeDefined();
    expect((await portals('boughtPieces', 'paid')) ?? []).toEqual([]);
  });

  it('is said to be theirs on a card, exactly where it opens', async () => {
    for (const name of ['paid', 'followers'] as const) {
      expect(
        await who(everybody, async (me) =>
          (await access.listPiecesOpenedByPortals(me, world.orgId)).includes(
            world.piece(name)
          )
        ),
        name
      ).toEqual(EARLY);
    }
  });

  it('counts as being in the portal, when they use it', async () => {
    const used = await who([...EARLY, 'given'], async (me) => {
      await touchPortalActivity(db, me, world.piece('only'));
      const [row] = await db
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.userId, me),
            eq(courseEnrollments.courseId, live)
          )
        );
      return (row?.lastActivityAt?.getTime() ?? 0) > Date.now() - 60_000;
    });
    expect(used).toEqual(EARLY);
  });

  it('is told of when a dispute holds it back', async () => {
    const paused = (name: Person) =>
      resolveDisputePause(
        { db, purchaseService },
        world.person(name),
        world.piece('only')
      );
    expect(await paused('monthlyDisputed')).not.toBeNull();
    await db
      .update(courseSubscriptions)
      .set({ createdAt: day(15) })
      .where(eq(courseSubscriptions.userId, world.person('monthlyDisputed')));
    expect(await paused('monthlyDisputed')).toBeNull();
  });
});

describe('on offer: never what was taken out', () => {
  const OUT = ['paid', 'followers', 'team', 'only', 'recording'] as const;

  it('the sales page, the lists and their counts', async () => {
    const page = await journey.getCoursePage(
      world.orgId,
      world.slug('portal-live')
    );
    expect(page?.stages.map(({ name }) => name)).toEqual([
      'Stage one',
      'Stage three',
    ]);
    const titles = page?.stages.flatMap(({ practices }) =>
      practices.map(({ title }) => title)
    );
    expect(titles).toEqual([
      'piece free',
      'piece members',
      'piece written',
      'piece inTwoPortals',
      'piece free',
    ]);
    const [card] = (await journey.listPublishedJourneys(world.orgId)).filter(
      ({ slug }) => slug === world.slug('portal-live')
    );
    expect(card).toMatchObject({ stageCount: 2, practiceCount: 5 });
    expect(card?.stageNames).toEqual(['Stage one', 'Stage three']);
    const [mine] = (
      await journey.listEnrolledJourneys(world.person('bought'), world.orgId)
    ).filter(({ slug }) => slug === world.slug('portal-live'));
    // `free` twice, as the path has it; `only` was done and taken out.
    expect(mine).toMatchObject({ practiceCount: 6, completedPractices: 2 });
    const [row] = (await journey.listJourneysForOrg(world.orgId)).filter(
      ({ slug }) => slug === world.slug('portal-live')
    );
    expect(row).toMatchObject({ stageCount: 2, practiceCount: 8 });
  });

  it('search, the names in a portal, and where a piece is', async () => {
    for (const name of OUT) {
      const found = await journey.listPublishedJourneys(world.orgId, {
        q: `piece ${name}`,
      });
      expect(found, name).toEqual([]);
      expect(
        (await journey.getContentCourses(world.piece(name))).courses,
        name
      ).toEqual([]);
      expect(
        await journey.getContentPortalUses(
          world.piece(name),
          world.person('creator')
        ),
        name
      ).toEqual({ inPortal: false, uses: [] });
    }
    expect(
      await journey.listPublishedJourneys(world.orgId, { q: 'Stage two' })
    ).toEqual([]);
    const names = (await journey.listPortalPracticeNames(world.orgId)).flatMap(
      ({ practices: held }) => held
    );
    expect(names).toContain('piece members');
    for (const name of OUT) expect(names).not.toContain(`piece ${name}`);
    // The third stage is the second one now.
    const [where] = (
      await journey.getContentCourses(world.piece('inTwoPortals'))
    ).courses;
    expect(where).toMatchObject({
      stage: { number: 2, name: 'Stage three' },
      position: 4,
      total: 5,
    });
  });

  it('the topics of a portal, and what comes next', async () => {
    const topic = takeFirst(
      await db
        .insert(categories)
        .values({
          organizationId: world.orgId,
          creatorId: world.person('creator'),
          name: 'Rest',
          slug: 'rest',
        })
        .returning()
    );
    await db.insert(contentCategories).values({
      contentId: world.piece('paid'),
      categoryId: topic.id,
    });
    const [card] = (await journey.listPublishedJourneys(world.orgId)).filter(
      ({ slug }) => slug === world.slug('portal-live')
    );
    expect(card?.categorySlugs).toEqual([]);
    const [mine] = (
      await journey.listEnrolledJourneys(world.person('bought'), world.orgId)
    ).filter(({ slug }) => slug === world.slug('portal-live'));
    // `free` is done and `paid` was next.
    expect(mine?.nextPractice?.title).toBe('piece members');
  });

  it('never stands in the way of finishing, and undoes nothing', async () => {
    const me = world.person('given');
    const tick = (name: Piece) =>
      journey.recordPracticeCompletion(me, world.piece(name), 'manual');
    for (const name of ['free', 'members', 'written', 'withdrawn'] as const) {
      expect((await tick(name)).finished, name).toEqual([]);
    }
    expect((await tick('inTwoPortals')).finished).toMatchObject([
      { courseId: live },
    ]);
    const finishedAt = async (name: Person) =>
      (
        await db
          .select()
          .from(courseEnrollments)
          .where(
            and(
              eq(courseEnrollments.userId, world.person(name)),
              eq(courseEnrollments.courseId, live)
            )
          )
      )[0]?.completedAt ?? null;
    expect(await finishedAt('given')).not.toBeNull();

    await journey.enterPortal(world.person('finished'), live);
    expect(await finishedAt('finished')).not.toBeNull();
    await journey.takeBackPractice(
      world.person('finished'),
      world.piece('only')
    );
    expect(await finishedAt('finished')).not.toBeNull();
    await journey.takeBackPractice(
      world.person('finished'),
      world.piece('free')
    );
    expect(await finishedAt('finished')).toBeNull();
  });
});

describe('today’s curriculum editor beside it', () => {
  const editor = () => journey.getCourseCurriculumForEditor(world.orgId, live);
  const save = async (
    change: (
      stages: { id: string; name: string; practices: { contentId: string }[] }[]
    ) => unknown = () => undefined
  ) => {
    const { stages } = await editor();
    const sent = stages.map(({ id, name, practices }) => ({
      id,
      name,
      practices: practices.map(({ contentId }) => ({ contentId })),
    }));
    change(sent);
    return journey.saveCurriculum(world.orgId, live, {
      stages: sent.map((stage) => ({ ...stage, gloss: null })),
    });
  };
  const rows = async () =>
    db
      .select({
        contentId: stagePractices.contentId,
        retiredAt: stagePractices.retiredAt,
      })
      .from(stagePractices)
      .where(eq(stagePractices.stageId, world.stage('live', 'one')));

  it('doesn’t show it, and a save doesn’t take it from anybody', async () => {
    expect((await editor()).stages.map(({ name }) => name)).toEqual([
      'Stage one',
      'Stage three',
    ]);
    await save();
    expect(
      (await rows()).find(({ contentId }) => contentId === world.piece('paid'))
        ?.retiredAt
    ).toEqual(TAKEN_OUT);
    const [two] = await db
      .select()
      .from(courseStages)
      .where(eq(courseStages.id, world.stage('live', 'two')));
    expect(two).toMatchObject({ deletedAt: null, retiredAt: TAKEN_OUT });
    expect(
      await access.canView(world.person('bought'), world.piece('only'))
    ).toBe(true);
  });

  it('puts it back as the row it was', async () => {
    await save(([one]) =>
      one?.practices.push({ contentId: world.piece('paid') })
    );
    const back = (await rows()).filter(
      ({ contentId }) => contentId === world.piece('paid')
    );
    expect(back).toEqual([{ contentId: world.piece('paid'), retiredAt: null }]);
    expect(
      await access.canView(world.person('given'), world.piece('paid'))
    ).toBe(true);
  });

  it('gives its place to another stage', async () => {
    // `two` stood second; the save above has moved `three` there.
    await save();
    const order = await db
      .select({ name: courseStages.name, at: courseStages.sortOrder })
      .from(courseStages)
      .where(eq(courseStages.courseId, live));
    expect(order).toEqual(
      expect.arrayContaining([
        { name: 'Stage two', at: 1 },
        { name: 'Stage three', at: 1 },
      ])
    );
  });
});

describe('a portal taken off a membership', () => {
  const takeOff = (on: Date) =>
    db
      .update(courseTierAccess)
      .set({ removedAt: on })
      .where(
        and(
          eq(courseTierAccess.courseId, live),
          eq(courseTierAccess.tierId, world.tierAll)
        )
      );

  it('stays with its members until their next payment', async () => {
    // Everybody's paid month began on the 10th.
    await takeOff(day(12));
    expect(await access.canEnterCourse(world.person('member'), live)).toBe(
      true
    );
    await takeOff(day(9));
    expect(await access.canEnterCourse(world.person('member'), live)).toBe(
      false
    );
    expect([
      ...(await access.canEnterCoursesBatch(world.person('member'), [live])),
    ]).toEqual([[live, false]]);
    expect(await access.canEnterCourse(world.person('bought'), live)).toBe(
      true
    );
  });

  it('gives no older right once that has ended', async () => {
    // A member since the 1st, and given the portal itself on the 15th.
    const me = world.person('member');
    await db.insert(entitlements).values({
      userId: me,
      organizationId: world.orgId,
      courseId: live,
      source: 'grant',
      grantedAt: day(15),
    });
    await takeOff(day(11));
    expect(await access.canView(me, world.piece('only'))).toBe(true);
    await takeOff(day(9));
    expect(await access.canEnterCourse(me, live)).toBe(true);
    expect(await access.canView(me, world.piece('only'))).toBe(false);
  });

  it('is offered with it no more', async () => {
    await takeOff(day(12));
    const offer = await offers.getCourseOffer(live, null);
    expect(offer.tiers.map(({ tierId }) => tierId)).toEqual([world.tierOther]);
    const cards = await journey.listPublishedJourneys(world.orgId);
    expect(
      cards.find(({ slug }) => slug === world.slug('portal-live'))
        ?.includedInTierIds
    ).toEqual([world.tierOther]);
    const list = await plans.listTierItems(world.orgId, world.tierAll, {
      page: 1,
      limit: 50,
      filter: 'included',
      kind: 'course',
    });
    expect(list.items.map(({ title }) => title)).not.toContain('portal live');
    const other = await plans.listTierItems(world.orgId, world.tierOther, {
      page: 1,
      limit: 50,
      filter: 'included',
      kind: 'course',
    });
    expect(other.items).toMatchObject([
      { title: 'portal live', otherTierIds: [], stageCount: 2 },
    ]);
    const summary = JSON.stringify(await plans.getAccessSummary(world.orgId));
    const impact = JSON.stringify(
      await plans.getDeleteImpact(world.orgId, world.tierOther)
    );
    await db
      .delete(courseTierAccess)
      .where(
        and(
          eq(courseTierAccess.courseId, live),
          eq(courseTierAccess.tierId, world.tierAll)
        )
      );
    // Taken off, it is counted as if it had never been there.
    expect(JSON.stringify(await plans.getAccessSummary(world.orgId))).toBe(
      summary
    );
    expect(
      JSON.stringify(await plans.getDeleteImpact(world.orgId, world.tierOther))
    ).toBe(impact);
  });

  it('is no way of earning by itself', async () => {
    const empty = { id: world.portal('empty'), priceCents: null };
    await dropPlansOf(db, [empty.id]);
    expect(await courseEarnsMoney(db, world.orgId, empty)).toBe(true);
    await db
      .update(courseTierAccess)
      .set({ removedAt: day(12) })
      .where(eq(courseTierAccess.courseId, empty.id));
    expect(await courseEarnsMoney(db, world.orgId, empty)).toBe(false);
  });
});

describe('somebody who moved from one membership to another', () => {
  // `live` is opened by All since ever, and by Other since the 15th. What was
  // taken out of it went on the 12th.
  const keeps = (name: Person) =>
    access.canView(world.person(name), world.piece('only'));
  const enters = (name: Person) =>
    access.canEnterCourse(world.person(name), live);
  /** As a payment does it, and then the day it was. */
  const moves = async (name: Person, tierId: string, on: Date) => {
    const mine = eq(subscriptions.userId, world.person(name));
    const { id } = takeFirst(
      await db.select({ id: subscriptions.id }).from(subscriptions).where(mine)
    );
    await db.update(subscriptions).set({ tierId }).where(mine);
    const written = await db
      .select()
      .from(membershipMoves)
      .where(eq(membershipMoves.subscriptionId, id))
      .orderBy(desc(membershipMoves.movedAt))
      .limit(1);
    await db
      .update(membershipMoves)
      .set({ movedAt: on })
      .where(eq(membershipMoves.id, takeFirst(written).id));
  };
  /** Those of this world: other tests stand on the same database. */
  const forget = () =>
    db
      .delete(membershipMoves)
      .where(
        inArray(membershipMoves.fromTierId, [world.tierAll, world.tierOther])
      );
  const opens = (
    tierId: string,
    over: { createdAt?: Date; removedAt?: Date }
  ) =>
    db
      .update(courseTierAccess)
      .set(over)
      .where(
        and(
          eq(courseTierAccess.courseId, live),
          eq(courseTierAccess.tierId, tierId)
        )
      );

  it('to one that opens it, after that day, has what it holds now', async () => {
    await moves('memberOfOther', world.tierAll, day(20));
    expect(await enters('memberOfOther')).toBe(true);
    expect(await keeps('memberOfOther')).toBe(false);
  });

  it('between two that both open it loses nothing', async () => {
    expect(await keeps('member')).toBe(true);
    // Other opens it only since the 15th: what counts is the one they were on.
    await moves('member', world.tierOther, day(20));
    expect(await enters('member')).toBe(true);
    expect(await keeps('member')).toBe(true);
  });

  it('loses nothing when the one they left is deleted, or stops opening it', async () => {
    await db
      .update(courses)
      .set({ words: {} as typeof courses.$inferInsert.words })
      .where(eq(courses.id, live));
    await moves('member', world.tierOther, day(20));
    expect(await keeps('member')).toBe(true);
    await takeOffCourses(db, {
      organizationId: world.orgId,
      tierId: world.tierAll,
    });
    expect(await enters('member')).toBe(true);
    expect(await keeps('member')).toBe(true);
    const left = await db
      .select({
        courseId: courseTierAccess.courseId,
        removedAt: courseTierAccess.removedAt,
      })
      .from(courseTierAccess)
      .where(eq(courseTierAccess.tierId, world.tierAll));
    // Of every portal that isn't the maker's the row goes, as ever.
    expect(left).toEqual([{ courseId: live, removedAt: expect.any(Date) }]);
  });

  it('unticked on the membership’s own page, the day is written down', async () => {
    await db
      .update(courses)
      .set({ words: {} as typeof courses.$inferInsert.words })
      .where(eq(courses.id, live));
    await new PlanAccessService({
      db,
      environment: 'test',
      offers: undefined,
    }).setTierItems(world.orgId, world.tierAll, {
      add: { contentIds: [], courseIds: [] },
      remove: { contentIds: [], courseIds: [live, world.portal('second')] },
    });
    const left = await db
      .select({
        courseId: courseTierAccess.courseId,
        removed: courseTierAccess.removedAt,
      })
      .from(courseTierAccess)
      .where(
        and(
          eq(courseTierAccess.tierId, world.tierAll),
          inArray(courseTierAccess.courseId, [live, world.portal('second')])
        )
      );
    expect(left).toEqual([{ courseId: live, removed: expect.any(Date) }]);
    // Its members keep it until they pay again, as when a publish takes it off.
    expect(await enters('member')).toBe(true);
  });

  it('more than once is asked for the one they were on that day', async () => {
    // Twice since that day: the first of the two says where they were.
    await moves('member', world.tierOther, day(14));
    await moves('member', world.tierAll, day(20));
    expect(await keeps('member')).toBe(true);
    await forget();
    await moves('memberOfOther', world.tierAll, day(11));
    await moves('memberOfOther', world.tierOther, day(20));
    expect(await keeps('memberOfOther')).toBe(true);
    await moves('member', world.tierOther, day(11));
    await moves('member', world.tierAll, day(20));
    expect(await keeps('member')).toBe(false);
    // The very moment it was taken out counts for them, as everywhere.
    await forget();
    await moves('member', world.tierOther, TAKEN_OUT);
    expect(await keeps('member')).toBe(false);
    await moves('memberOfOther', world.tierAll, TAKEN_OUT);
    expect(await keeps('memberOfOther')).toBe(true);
  });

  it('from one that no longer opened it by then keeps nothing', async () => {
    await opens(world.tierAll, { removedAt: day(11) });
    // While they are on it, they have the rest of what they paid for.
    expect(await keeps('member')).toBe(true);
    await moves('member', world.tierOther, day(20));
    expect(await enters('member')).toBe(true);
    expect(await keeps('member')).toBe(false);
  });

  it('to one it was taken off before they came has no part of it', async () => {
    // Everybody's paid month began on the 10th.
    await opens(world.tierAll, { removedAt: day(14) });
    await opens(world.tierOther, { removedAt: day(9) });
    await moves('memberOfOther', world.tierAll, day(13));
    expect(await enters('memberOfOther')).toBe(true);
    await forget();
    await moves('member', world.tierOther, day(1));
    await moves('member', world.tierAll, day(16));
    expect(await enters('member')).toBe(false);
  });

  it('is written down by the database, and only when they did', async () => {
    const mine = eq(subscriptions.userId, world.person('member'));
    const written = async () =>
      db
        .select({ from: membershipMoves.fromTierId })
        .from(membershipMoves)
        .innerJoin(
          subscriptions,
          eq(subscriptions.id, membershipMoves.subscriptionId)
        )
        .where(mine)
        .orderBy(membershipMoves.movedAt);
    await db.update(subscriptions).set({ status: 'cancelling' }).where(mine);
    await db
      .update(subscriptions)
      .set({ tierId: world.tierAll, status: 'active' })
      .where(mine);
    expect(await written()).toEqual([]);
    await db.update(subscriptions).set({ tierId: world.tierOther }).where(mine);
    await db.update(subscriptions).set({ tierId: world.tierAll }).where(mine);
    expect(await written()).toEqual([
      { from: world.tierAll },
      { from: world.tierOther },
    ]);
    // It goes with the subscription, and never keeps one from going.
    await db.delete(subscriptions).where(mine);
    expect(await written()).toEqual([]);
  });
});

describe('saving which memberships open a portal', () => {
  const held = async () =>
    Object.fromEntries(
      (
        await db
          .select()
          .from(courseTierAccess)
          .where(eq(courseTierAccess.courseId, live))
      ).map((row) => [
        row.tierId === world.tierAll ? 'all' : 'other',
        { since: row.createdAt, removed: row.removedAt },
      ])
    );
  beforeEach(() =>
    // The save asks for payouts only of a portal on sale.
    db.execute(`UPDATE courses SET status = 'draft' WHERE id = '${live}'`)
  );

  it('leaves the day of each one that stays', async () => {
    const before = await held();
    await offers.setTierAccess(world.orgId, live, [
      world.tierOther,
      world.tierAll,
    ]);
    expect(await held()).toEqual(before);
    await offers.setTierAccess(world.orgId, live, [world.tierOther]);
    expect(await held()).toEqual({ other: before.other });
    // So nobody's right starts again, and what they keep stays kept.
    expect(before.other?.since).toEqual(day(15));
  });

  it('writes today on a new one, and on none that was there', async () => {
    await offers.setTierAccess(world.orgId, live, [world.tierOther]);
    await offers.setTierAccess(world.orgId, live, [
      world.tierOther,
      world.tierAll,
    ]);
    const now = await held();
    expect(now.other?.since).toEqual(day(15));
    expect(now.all?.since?.getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it('brings one back that was taken off, and takes nobody’s last days', async () => {
    await db
      .update(courseTierAccess)
      .set({ removedAt: day(12) })
      .where(eq(courseTierAccess.courseId, live));
    // `all` was taken off; its members have paid until their next payment.
    await offers.setTierAccess(world.orgId, live, [world.tierOther]);
    expect(await held()).toEqual({
      all: { since: null, removed: day(12) },
      other: { since: day(15), removed: null },
    });
    await plans.setTierItems(world.orgId, world.tierAll, {
      add: { contentIds: [], courseIds: [live] },
      remove: { contentIds: [], courseIds: [] },
    });
    expect((await held()).all).toEqual({ since: null, removed: null });
  });
});
