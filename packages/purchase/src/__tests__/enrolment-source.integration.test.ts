/**
 * How somebody came to be in a portal, once they have paid for it.
 *
 * A member is recorded in a portal the first time they go in
 * (`first_access`). The member pages read `course_enrollments.source` to know
 * a portal was bought, so a purchase has to say so over that; and nothing may
 * ever be said over a purchase.
 *
 * Real DB. Every row hangs off this file's own organisation and users.
 */
import { randomUUID } from 'node:crypto';
import {
  courseEnrollments,
  courses,
  organizations,
  users,
} from '@codex/database/schema';
import {
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  takeFirst,
  teardownTestDatabase,
} from '@codex/test-utils';
import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  writeCoursePurchaseEntitlement,
  writeCourseSubscriptionEntitlement,
} from '../services/entitlement-writer';

describe('how somebody came to be in a portal, once they pay for it', () => {
  let db: Database;
  let orgId: string;
  let courseId: string;
  let member: string;
  let other: string;
  let people: string[] = [];

  beforeAll(async () => {
    db = setupTestDatabase();
    people = await seedTestUsers(db, 3);
    const [creatorId] = people;
    [, member, other] = people as [string, string, string];
    orgId = takeFirst(
      await db
        .insert(organizations)
        .values({ name: 'Source Org', slug: createUniqueSlug('source') })
        .returning()
    ).id;
    courseId = takeFirst(
      await db
        .insert(courses)
        .values({
          organizationId: orgId,
          creatorId: creatorId as string,
          slug: createUniqueSlug('portal'),
          title: 'Bone Deep',
          status: 'published',
        })
        .returning()
    ).id;
  });

  afterAll(async () => {
    await db.delete(organizations).where(eq(organizations.id, orgId));
    await db.delete(users).where(inArray(users.id, people));
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await db
      .delete(courseEnrollments)
      .where(eq(courseEnrollments.courseId, courseId));
  });

  const row = async (userId: string) =>
    takeFirst(
      await db
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.userId, userId),
            eq(courseEnrollments.courseId, courseId)
          )
        )
    );
  const wentIn = (userId: string) =>
    db.insert(courseEnrollments).values({
      userId,
      courseId,
      source: 'first_access',
      enrolledAt: new Date('2026-01-02T00:00:00Z'),
      lastActivityAt: new Date('2026-02-03T00:00:00Z'),
      completedAt: new Date('2026-03-04T00:00:00Z'),
    });
  const buy = (userId: string) =>
    writeCoursePurchaseEntitlement(db, {
      userId,
      organizationId: orgId,
      courseId,
      purchaseId: randomUUID(),
    });
  const takeItsPlan = (userId: string) =>
    writeCourseSubscriptionEntitlement(db, {
      userId,
      organizationId: orgId,
      courseId,
      courseSubscriptionId: randomUUID(),
      expiresAt: new Date(Date.now() + 86_400_000),
    });

  it('a member who buys it has bought it, and keeps their days', async () => {
    await wentIn(member);
    const before = await row(member);
    await buy(member);
    expect(await row(member)).toMatchObject({
      source: 'course_purchase',
      id: before.id,
      enrolledAt: before.enrolledAt,
      lastActivityAt: before.lastActivityAt,
      completedAt: before.completedAt,
    });
  });

  it("a member who takes the portal's own plan is on it", async () => {
    await wentIn(member);
    await takeItsPlan(member);
    expect((await row(member)).source).toBe('course_subscription');
  });

  it("somebody on the portal's own plan who buys it has bought it", async () => {
    await takeItsPlan(member);
    const before = await row(member);
    expect(before.source).toBe('course_subscription');
    await buy(member);
    expect(await row(member)).toMatchObject({
      source: 'course_purchase',
      id: before.id,
      enrolledAt: before.enrolledAt,
    });
  });

  it('nothing is said over a purchase', async () => {
    await buy(member);
    const before = await row(member);
    await takeItsPlan(member);
    // Nor is the record touched by buying it again.
    await buy(member);
    expect(await row(member)).toEqual(before);
  });

  it("another person's record is not touched", async () => {
    await wentIn(member);
    await wentIn(other);
    await buy(member);
    expect((await row(other)).source).toBe('first_access');
  });
});
