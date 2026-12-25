/**
 * A small world of portals for the tests about being in one: a space, its
 * membership, members, portals the membership opens, and practices. Every row
 * hangs off its own organisations and people, and `clear()` removes them all.
 */
import {
  content,
  courseEnrollments,
  courseStages,
  courses,
  courseTierAccess,
  entitlements,
  landingPages,
  mediaItems,
  organizations,
  practiceCompletions,
  stagePractices,
  subscriptions,
  subscriptionTiers,
  users,
} from '@codex/database/schema';
import type { PurchaseService } from '@codex/purchase';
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
import { vi } from 'vitest';
import { ContentAccessService } from '../../ContentAccessService';
import { CourseJourneyService } from '../../course-journey-service';

export const DAY = 86_400_000;

export async function portalWorld() {
  const db: Database = setupTestDatabase();
  const journey = new CourseJourneyService({
    db,
    environment: 'test',
    offers: undefined,
  });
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
  const creator = takeFirst(await seedTestUsers(db, 1));
  const people = [creator];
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

  const orgId = await newOrg();
  const tierId = takeFirst(
    await db
      .insert(subscriptionTiers)
      .values(createTestTierInput(orgId, { sortOrder: 1 }))
      .returning()
  ).id;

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
            publishedAt: new Date(),
            ...values,
          })
        )
        .returning()
    );
    await db.insert(stagePractices).values({ stageId, contentId: id });
    return id;
  }

  /** Put a piece in another stage as well. */
  const hold = (stageId: string, contentId: string) =>
    db.insert(stagePractices).values({ stageId, contentId });

  /** Its sales page: without one a portal has no card. */
  const page = (courseId: string) =>
    db.insert(landingPages).values({
      organizationId: orgId,
      creatorId: creator,
      pageType: 'course',
      subjectType: 'course',
      subjectId: courseId,
      slug: createUniqueSlug('page'),
      title: 'Bone Deep',
      status: 'published',
    });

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

  async function clear() {
    await db
      .delete(subscriptions)
      .where(inArray(subscriptions.organizationId, orgIds));
    await db
      .delete(entitlements)
      .where(inArray(entitlements.organizationId, orgIds));
    await db
      .delete(landingPages)
      .where(inArray(landingPages.organizationId, orgIds));
    await db.delete(courses).where(inArray(courses.organizationId, orgIds));
    await db.delete(content).where(inArray(content.organizationId, orgIds));
    await db.delete(mediaItems).where(inArray(mediaItems.creatorId, people));
    await db
      .delete(subscriptionTiers)
      .where(inArray(subscriptionTiers.organizationId, orgIds));
    await db.delete(organizations).where(inArray(organizations.id, orgIds));
    await db.delete(users).where(inArray(users.id, people));
    await teardownTestDatabase();
  }

  return {
    db,
    journey,
    access,
    creator,
    orgId,
    tierId,
    newOrg,
    person,
    portal,
    stage,
    practice,
    hold,
    page,
    tick,
    rows,
    needsEntry,
    clear,
  };
}

export type PortalWorld = Awaited<ReturnType<typeof portalWorld>>;
