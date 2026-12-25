/**
 * Going into a portal.
 *
 * The first time writes the person down in it, once. The record is what lists
 * the portal as theirs and never what opens it: it is written only for
 * somebody the portal is open to, and it opens nothing for anybody.
 *
 * Real DB. Every row hangs off this file's own organisations and users.
 */
import { randomUUID } from 'node:crypto';
import {
  content,
  courseEnrollments,
  courseStages,
  courses,
  courseTierAccess,
  entitlements,
  organizations,
  practiceCompletions,
  stagePractices,
  subscriptions,
  subscriptionTiers,
  users,
} from '@codex/database/schema';
import {
  type PurchaseService,
  writeCoursePurchaseEntitlement,
} from '@codex/purchase';
import { ForbiddenError } from '@codex/service-errors';
import {
  createTestContentInput,
  createTestSubscriptionInput,
  createTestTierInput,
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  takeFirst,
  teardownTestDatabase,
} from '@codex/test-utils';
import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ContentAccessService } from '../ContentAccessService';
import { CourseInsightsService } from '../course-insights-service';
import { CourseJourneyService } from '../course-journey-service';

const DAY = 86_400_000;

describe('going into a portal', () => {
  let db: Database;
  let journey: CourseJourneyService;
  let access: ContentAccessService;
  let creator: string;
  let orgId: string;
  let tierId: string;
  let people: string[] = [];
  const orgIds: string[] = [];

  async function newOrg(deleted = false) {
    const { id } = takeFirst(
      await db
        .insert(organizations)
        .values({
          name: 'Entry Org',
          slug: createUniqueSlug('entry'),
          deletedAt: deleted ? new Date() : null,
        })
        .returning()
    );
    orgIds.push(id);
    return id;
  }

  /** Somebody new, a member unless told otherwise. */
  async function person(membership: 'live' | 'ended' | 'none' = 'live') {
    const [id] = await seedTestUsers(db, 1);
    if (!id) throw new Error('failed to seed a user');
    people.push(id);
    if (membership !== 'none') {
      await db.insert(subscriptions).values(
        createTestSubscriptionInput(id, orgId, tierId, {
          currentPeriodStart: new Date(Date.now() - 40 * DAY),
          currentPeriodEnd: new Date(
            Date.now() + (membership === 'live' ? 10 : -10) * DAY
          ),
        })
      );
    }
    return id;
  }

  /** A portal the membership opens, with one stage. */
  async function portal(values: Partial<typeof courses.$inferInsert> = {}) {
    const row = takeFirst(
      await db
        .insert(courses)
        .values({
          organizationId: orgId,
          creatorId: creator,
          slug: createUniqueSlug('portal'),
          title: 'Bone Deep',
          status: 'published',
          publishedAt: new Date(),
          ...values,
        })
        .returning()
    );
    if (row.organizationId === orgId) {
      await db
        .insert(courseTierAccess)
        .values({ courseId: row.id, tierId, organizationId: orgId });
    }
    const stageId = await stage(row.id, 1);
    return { id: row.id, stageId };
  }

  async function stage(courseId: string, sortOrder: number, deleted = false) {
    return takeFirst(
      await db
        .insert(courseStages)
        .values({
          courseId,
          name: `Stage ${sortOrder}`,
          sortOrder,
          deletedAt: deleted ? new Date() : null,
        })
        .returning()
    ).id;
  }

  async function practice(
    stageId: string,
    values: Parameters<typeof createTestContentInput>[1] = {}
  ) {
    const { id } = takeFirst(
      await db
        .insert(content)
        .values(
          createTestContentInput(creator, {
            organizationId: orgId,
            status: 'published',
            ...values,
          })
        )
        .returning()
    );
    await db.insert(stagePractices).values({ stageId, contentId: id });
    return id;
  }

  const tick = (userId: string, contentId: string, day: string) =>
    db.insert(practiceCompletions).values({
      userId,
      contentId,
      source: 'manual',
      completedAt: new Date(day),
    });

  const rows = (userId: string, courseId: string) =>
    db
      .select()
      .from(courseEnrollments)
      .where(
        and(
          eq(courseEnrollments.userId, userId),
          eq(courseEnrollments.courseId, courseId)
        )
      );

  const needsEntry = async (userId: string, courseId: string) =>
    (await journey.getCourseDashboard(userId, courseId))?.enrollment.needsEntry;

  const refusal = (userId: string, courseId: string) =>
    journey.enterPortal(userId, courseId).then(
      () => 'let in',
      (error: unknown) => error
    );

  beforeAll(async () => {
    db = setupTestDatabase();
    journey = new CourseJourneyService({
      db,
      environment: 'test',
      offers: undefined,
    });
    access = new ContentAccessService({
      db,
      environment: 'test',
      r2: { generateSignedUrl: vi.fn(), getObjectText: vi.fn() },
      purchaseService: {
        verifyPurchase: vi.fn(async () => false),
      } as unknown as PurchaseService,
    });
    creator = takeFirst(await seedTestUsers(db, 1));
    people = [creator];
    orgId = await newOrg();
    tierId = takeFirst(
      await db
        .insert(subscriptionTiers)
        .values(createTestTierInput(orgId, { sortOrder: 1 }))
        .returning()
    ).id;
  });

  afterAll(async () => {
    await db
      .delete(subscriptions)
      .where(inArray(subscriptions.organizationId, orgIds));
    await db
      .delete(entitlements)
      .where(inArray(entitlements.organizationId, orgIds));
    await db.delete(courses).where(inArray(courses.organizationId, orgIds));
    await db.delete(content).where(inArray(content.organizationId, orgIds));
    await db
      .delete(subscriptionTiers)
      .where(inArray(subscriptionTiers.organizationId, orgIds));
    await db.delete(organizations).where(inArray(organizations.id, orgIds));
    await db.delete(users).where(inArray(users.id, people));
    await teardownTestDatabase();
  });

  describe('somebody it is open to', () => {
    it('is written down the first time, as using it now, and never again', async () => {
      const member = await person();
      const { id, stageId } = await portal();
      await practice(stageId);
      const from = Date.now();

      expect(await needsEntry(member, id)).toBe(true);
      const first = await journey.enterPortal(member, id);
      expect(first).toMatchObject({ first: true, finished: [] });

      const [written] = await rows(member, id);
      expect(written).toMatchObject({
        source: 'first_access',
        completedAt: null,
      });
      expect(written?.enrolledAt.toISOString()).toBe(first.enrolledAt);
      expect(written?.lastActivityAt?.getTime()).toBeGreaterThanOrEqual(from);

      expect(await needsEntry(member, id)).toBe(false);
      expect(await journey.enterPortal(member, id)).toEqual({
        enrolledAt: first.enrolledAt,
        first: false,
        finished: [],
      });
      // Not one column of it, the last activity included.
      expect(await rows(member, id)).toEqual([written]);
    });

    it('looking at the page writes nothing', async () => {
      const member = await person();
      const { id } = await portal();
      await journey.getCourseDashboard(member, id);
      expect(await rows(member, id)).toEqual([]);
    });

    it('is written down once when several ask together', async () => {
      const member = await person();
      const { id } = await portal();
      const answers = await Promise.all(
        Array.from({ length: 5 }, () => journey.enterPortal(member, id))
      );
      expect(answers.filter((a) => a.first)).toHaveLength(1);
      expect(new Set(answers.map((a) => a.enrolledAt)).size).toBe(1);
      expect(await rows(member, id)).toHaveLength(1);
    });

    it('buys it later, and has bought it since the day they first went in', async () => {
      const member = await person();
      const { id } = await portal();
      const { enrolledAt } = await journey.enterPortal(member, id);
      await writeCoursePurchaseEntitlement(db, {
        userId: member,
        organizationId: orgId,
        courseId: id,
        purchaseId: randomUUID(),
      });
      const [after] = await rows(member, id);
      expect(after?.source).toBe('course_purchase');
      expect(after?.enrolledAt.toISOString()).toBe(enrolledAt);

      // And going in does not say otherwise over it.
      expect(await journey.enterPortal(member, id)).toMatchObject({
        first: false,
      });
      expect((await rows(member, id))[0]?.source).toBe('course_purchase');
    });

    it("is counted in the creator's insights", async () => {
      const { id } = await portal();
      const insights = new CourseInsightsService({ db, environment: 'test' });
      const engagement = async () =>
        (await insights.getInsights(orgId, id, '30d')).engagement;
      const before = await engagement();
      await journey.enterPortal(await person(), id);
      await journey.enterPortal(await person(), id);
      const after = await engagement();
      expect(before.enrolledCount.value).toBe(0);
      expect(after.enrolledCount.value).toBe(2);
      expect(after.activeCount.value).toBe(2);
    });
  });

  describe('somebody it is closed to', () => {
    it.each([
      ['whose membership has ended', 'ended'],
      ['who has none', 'none'],
    ] as const)('%s is refused, and nothing is written', async (_who, membership) => {
      const visitor = await person(membership);
      const { id } = await portal();
      expect(await refusal(visitor, id)).toBeInstanceOf(ForbiddenError);
      expect(await rows(visitor, id)).toEqual([]);
    });

    it('keeps the record when a membership ends, and is refused all the same', async () => {
      const member = await person();
      const { id } = await portal();
      await journey.enterPortal(member, id);
      const before = await rows(member, id);
      expect(await access.canEnterCourse(member, id)).toBe(true);

      await db
        .update(subscriptions)
        .set({ currentPeriodEnd: new Date(Date.now() - DAY) })
        .where(eq(subscriptions.userId, member));

      expect(await access.canEnterCourse(member, id)).toBe(false);
      expect(await refusal(member, id)).toBeInstanceOf(ForbiddenError);
      expect(await rows(member, id)).toEqual(before);

      // Back again: already written down, so there is nothing to ask for.
      await db
        .update(subscriptions)
        .set({ currentPeriodEnd: new Date(Date.now() + DAY) })
        .where(eq(subscriptions.userId, member));
      expect(await access.canEnterCourse(member, id)).toBe(true);
      expect(await needsEntry(member, id)).toBe(false);
    });

    it('is told the same of a portal that is not there, was never out, or was taken away', async () => {
      const visitor = await person('none');
      const closed = await refusal(visitor, (await portal()).id);
      // Each of these is held outright, so only the portal itself can refuse.
      const heldIn = async (organizationId: string, courseId: string) => {
        await writeCoursePurchaseEntitlement(db, {
          userId: visitor,
          organizationId,
          courseId,
          purchaseId: randomUUID(),
        });
        await db
          .delete(courseEnrollments)
          .where(eq(courseEnrollments.courseId, courseId));
        return courseId;
      };
      const goneOrg = await newOrg(true);
      const portals = {
        'not there': randomUUID(),
        'never out': await heldIn(
          orgId,
          (await portal({ status: 'draft', publishedAt: null })).id
        ),
        deleted: await heldIn(
          orgId,
          (await portal({ deletedAt: new Date() })).id
        ),
        "a deleted space's": await heldIn(
          goneOrg,
          (await portal({ organizationId: goneOrg })).id
        ),
      };
      for (const [which, id] of Object.entries(portals)) {
        const told = await refusal(visitor, id);
        expect(told, which).toBeInstanceOf(ForbiddenError);
        const { message, code, statusCode, context } = told as ForbiddenError;
        expect({ message, code, statusCode, context }, which).toEqual({
          message: (closed as ForbiddenError).message,
          code: (closed as ForbiddenError).code,
          statusCode: 403,
          context: (closed as ForbiddenError).context,
        });
        expect(await rows(visitor, id), which).toEqual([]);
      }
    });
  });

  describe('a portal finished with no tick left to say so', () => {
    it('gets the day of the last tick, once, and only for the one who finished it', async () => {
      const member = await person();
      const other = await person();
      const { id, stageId } = await portal();
      const one = await practice(stageId);
      const two = await practice(stageId);
      const dropped = await practice(stageId);
      await journey.enterPortal(member, id);
      await journey.enterPortal(other, id);
      await tick(member, one, '2026-03-09T10:00:00Z');
      await tick(member, two, '2026-03-04T10:00:00Z');
      expect(await needsEntry(member, id)).toBe(false);
      expect((await journey.enterPortal(member, id)).finished).toEqual([]);

      // The creator takes out the only one they hadn't done.
      await db
        .update(content)
        .set({ deletedAt: new Date() })
        .where(eq(content.id, dropped));

      expect(await needsEntry(member, id)).toBe(true);
      expect(await needsEntry(other, id)).toBe(false);
      expect(await journey.enterPortal(member, id)).toMatchObject({
        first: false,
        finished: [
          {
            courseId: id,
            title: 'Bone Deep',
            completedAt: '2026-03-09T10:00:00.000Z',
          },
        ],
      });
      expect((await rows(member, id))[0]?.completedAt).toEqual(
        new Date('2026-03-09T10:00:00Z')
      );
      expect((await rows(other, id))[0]?.completedAt).toBeNull();

      expect(await needsEntry(member, id)).toBe(false);
      expect((await journey.enterPortal(member, id)).finished).toEqual([]);
    });

    it('gets it as they first go in, when they had done everything elsewhere', async () => {
      const member = await person();
      const { id, stageId } = await portal();
      await tick(member, await practice(stageId), '2026-05-05T10:00:00Z');
      expect(await journey.enterPortal(member, id)).toMatchObject({
        first: true,
        finished: [{ courseId: id, completedAt: '2026-05-05T10:00:00.000Z' }],
      });
    });

    it('stays finished on its day when a practice is added', async () => {
      const member = await person();
      const { id, stageId } = await portal();
      await tick(member, await practice(stageId), '2026-05-05T10:00:00Z');
      await journey.enterPortal(member, id);
      await practice(stageId);
      expect(await needsEntry(member, id)).toBe(false);
      expect((await journey.enterPortal(member, id)).finished).toEqual([]);
      expect((await rows(member, id))[0]?.completedAt).toEqual(
        new Date('2026-05-05T10:00:00Z')
      );
    });

    // What counts as "everything". The dashboard says there is a day to
    // write, and the write decides whether there is: two readings of one
    // rule. Were the first ever wider, the page would ask on every visit.
    it.each<[string, boolean, (courseId: string, stageId: string) => unknown]>([
      ['nothing else', true, () => undefined],
      ['a practice still to do', false, (_c, stageId) => practice(stageId)],
      [
        'one never published',
        true,
        (_c, stageId) =>
          practice(stageId, { status: 'draft', publishedAt: null }),
      ],
      [
        'one published once, and taken down',
        false,
        (_c, stageId) =>
          practice(stageId, { status: 'draft', publishedAt: new Date() }),
      ],
      [
        'one deleted',
        true,
        (_c, stageId) => practice(stageId, { deletedAt: new Date() }),
      ],
      [
        'one in a deleted stage',
        true,
        async (courseId) => practice(await stage(courseId, 2, true)),
      ],
      ['an empty stage', true, (courseId) => stage(courseId, 2)],
    ])('with one done and %s: finished is %s, on the page and in the record', async (_name, finished, also) => {
      const member = await person();
      const { id, stageId } = await portal();
      await journey.enterPortal(member, id);
      await tick(member, await practice(stageId), '2026-05-05T10:00:00Z');
      await also(id, stageId);

      expect(await needsEntry(member, id)).toBe(finished);
      expect((await journey.enterPortal(member, id)).finished).toHaveLength(
        finished ? 1 : 0
      );
      expect(await needsEntry(member, id)).toBe(false);
    });

    it('is never finished with no practices in it', async () => {
      const member = await person();
      const { id } = await portal();
      expect((await journey.enterPortal(member, id)).finished).toEqual([]);
      expect(await needsEntry(member, id)).toBe(false);
    });
  });
});
