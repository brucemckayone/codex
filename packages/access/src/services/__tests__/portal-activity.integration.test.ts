/**
 * A portal's last activity is written (Codex-zuied).
 *
 * `course_enrollments.last_activity_at` orders a person's portals ("the one
 * you used last"), and only the seed wrote it. A recorded completion and a
 * saved progress now stamp it on the person's enrollment in every live portal
 * that holds the piece, and on nobody else's.
 */

import {
  content,
  courseEnrollments,
  courseStages,
  courses,
  organizationMemberships,
  organizations,
  stagePractices,
} from '@codex/database/schema';
import type { PurchaseService } from '@codex/purchase';
import {
  createTestContentInput,
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { and, eq, inArray } from 'drizzle-orm';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { ContentAccessService } from '../ContentAccessService';
import { CourseJourneyService } from '../course-journey-service';

/** Long before any test runs: a stamp moved off it is a fresh one. */
const LONG_AGO = new Date('2020-01-01T00:00:00.000Z');

describe('portal last activity (Codex-zuied)', () => {
  let db: Database;
  let journey: CourseJourneyService;
  let accessService: ContentAccessService;
  let viewerId: string;
  let otherUserId: string;
  /** The practice, in portal `heldIn` and in the deleted portal. */
  let pieceId: string;
  /** In no portal. */
  let soloPieceId: string;
  /** Holds the practice. */
  let heldIn: string;
  /** Enrolled, but does not hold the practice. */
  let elsewhere: string;
  /** Held the practice, then soft-deleted. */
  let deletedPortal: string;

  async function createPortal(
    orgId: string,
    creatorId: string,
    deleted = false
  ) {
    const [row] = await db
      .insert(courses)
      .values({
        organizationId: orgId,
        creatorId,
        slug: createUniqueSlug('portal'),
        title: 'Portal',
        status: 'published',
        deletedAt: deleted ? new Date() : null,
      })
      .returning({ id: courses.id });
    if (!row) throw new Error('failed to create portal');
    const [stage] = await db
      .insert(courseStages)
      .values({ courseId: row.id, name: 'Stage 1', sortOrder: 1 })
      .returning({ id: courseStages.id });
    if (!stage) throw new Error('failed to create stage');
    return { portalId: row.id, stageId: stage.id };
  }

  async function lastActivity(userId: string, courseId: string) {
    const row = await db.query.courseEnrollments.findFirst({
      where: and(
        eq(courseEnrollments.userId, userId),
        eq(courseEnrollments.courseId, courseId)
      ),
      columns: { lastActivityAt: true },
    });
    return row?.lastActivityAt ?? null;
  }

  beforeAll(async () => {
    db = setupTestDatabase();
    journey = new CourseJourneyService({
      db,
      environment: 'test',
      offers: undefined,
    });
    accessService = new ContentAccessService({
      db,
      environment: 'test',
      r2: { generateSignedUrl: vi.fn(), getObjectText: vi.fn() },
      purchaseService: {
        verifyPurchase: vi.fn(async () => false),
      } as unknown as PurchaseService,
    });

    const [creator, viewer, other] = await seedTestUsers(db, 3);
    if (!creator || !viewer || !other) throw new Error('failed to seed users');
    viewerId = viewer;
    otherUserId = other;

    const [org] = await db
      .insert(organizations)
      .values({ name: 'Activity Org', slug: createUniqueSlug('activity-org') })
      .returning({ id: organizations.id });
    if (!org) throw new Error('failed to create org');

    // The viewer can open the org's pieces, so a progress save passes its gate.
    await db.insert(organizationMemberships).values({
      userId: viewerId,
      organizationId: org.id,
      role: 'owner',
      status: 'active',
    });

    const [piece, solo] = await db
      .insert(content)
      .values([
        createTestContentInput(creator, {
          organizationId: org.id,
          status: 'published',
        }),
        createTestContentInput(creator, {
          organizationId: org.id,
          status: 'published',
        }),
      ])
      .returning({ id: content.id });
    if (!piece || !solo) throw new Error('failed to create pieces');
    pieceId = piece.id;
    soloPieceId = solo.id;

    const held = await createPortal(org.id, creator);
    const other1 = await createPortal(org.id, creator);
    const gone = await createPortal(org.id, creator, true);
    heldIn = held.portalId;
    elsewhere = other1.portalId;
    deletedPortal = gone.portalId;
    await db.insert(stagePractices).values([
      { stageId: held.stageId, contentId: pieceId, sortOrder: 0 },
      { stageId: gone.stageId, contentId: pieceId, sortOrder: 0 },
    ]);

    await db.insert(courseEnrollments).values([
      { userId: viewerId, courseId: heldIn, source: 'first_access' },
      { userId: viewerId, courseId: elsewhere, source: 'first_access' },
      { userId: viewerId, courseId: deletedPortal, source: 'first_access' },
      { userId: otherUserId, courseId: heldIn, source: 'first_access' },
    ]);
  });

  const resetActivity = () =>
    db
      .update(courseEnrollments)
      .set({ lastActivityAt: LONG_AGO })
      .where(
        inArray(courseEnrollments.courseId, [heldIn, elsewhere, deletedPortal])
      );

  beforeEach(async () => {
    await resetActivity();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  it("a recorded completion moves the person's last activity in the portal holding it", async () => {
    await journey.recordPracticeCompletion(viewerId, pieceId, 'manual');

    expect((await lastActivity(viewerId, heldIn))?.getTime()).toBeGreaterThan(
      LONG_AGO.getTime()
    );
    // Not another person's, not a portal without the piece, not a deleted one.
    expect(await lastActivity(otherUserId, heldIn)).toEqual(LONG_AGO);
    expect(await lastActivity(viewerId, elsewhere)).toEqual(LONG_AGO);
    expect(await lastActivity(viewerId, deletedPortal)).toEqual(LONG_AGO);
  });

  it('a repeat of a recorded completion moves nothing', async () => {
    // Recorded (or already there), then the stamp put back: the repeat below
    // records nothing, so it moves nothing.
    await journey.recordPracticeCompletion(viewerId, pieceId, 'manual');
    await resetActivity();

    await journey.recordPracticeCompletion(viewerId, pieceId, 'auto');

    expect(await lastActivity(viewerId, heldIn)).toEqual(LONG_AGO);
  });

  it("a saved progress moves the person's last activity in the portal holding it", async () => {
    await accessService.savePlaybackProgress(viewerId, {
      contentId: pieceId,
      positionSeconds: 30,
      durationSeconds: 600,
      completed: false,
    });

    expect((await lastActivity(viewerId, heldIn))?.getTime()).toBeGreaterThan(
      LONG_AGO.getTime()
    );
    expect(await lastActivity(otherUserId, heldIn)).toEqual(LONG_AGO);
    expect(await lastActivity(viewerId, elsewhere)).toEqual(LONG_AGO);
    expect(await lastActivity(viewerId, deletedPortal)).toEqual(LONG_AGO);
  });

  it('a saved progress on a piece in no portal moves nothing', async () => {
    await accessService.savePlaybackProgress(viewerId, {
      contentId: soloPieceId,
      positionSeconds: 30,
      durationSeconds: 600,
      completed: false,
    });

    expect(await lastActivity(viewerId, heldIn)).toEqual(LONG_AGO);
    expect(await lastActivity(otherUserId, heldIn)).toEqual(LONG_AGO);
    expect(await lastActivity(viewerId, elsewhere)).toEqual(LONG_AGO);
  });
});
