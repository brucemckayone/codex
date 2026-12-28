/** The emails about a course's monthly or yearly plan: to whom, and of what. */
import { CONTENT_STATUS } from '@codex/constants';
import type { DatabaseClient } from '@codex/database';
import {
  courseSubscriptionPlans,
  courseSubscriptions,
  courses,
  organizations,
  users,
} from '@codex/database/schema';
import { eq } from 'drizzle-orm';
import type { WebhookEmailPayload } from './subscription-service';

export interface CourseEmailContext {
  to: string;
  toName?: string;
  userName: string;
  courseTitle: string;
  courseSlug: string;
  courseGone: boolean;
  /** Its creator left, and `course-no-longer-offered` has told everybody. */
  offSale: boolean;
  /** Somebody could begin to pay for it by the month or the year now. */
  isSoldSo: boolean;
  orgSlug: string | null;
  orgName: string | null;
}

/**
 * Who a course subscription's email goes to and what it names, or null with no
 * address. Ids in, never an address out to a log.
 */
export async function courseEmailContext(
  db: DatabaseClient,
  courseSubscriptionId: string
): Promise<CourseEmailContext | null> {
  const [found] = await db
    .select({
      email: users.email,
      name: users.name,
      courseTitle: courses.title,
      courseSlug: courses.slug,
      status: courses.status,
      offSaleAt: courses.offSaleAt,
      deletedAt: courses.deletedAt,
      planIsSold: courseSubscriptionPlans.isActive,
      planDeletedAt: courseSubscriptionPlans.deletedAt,
      orgSlug: organizations.slug,
      orgName: organizations.name,
    })
    .from(courseSubscriptions)
    .innerJoin(users, eq(users.id, courseSubscriptions.userId))
    .innerJoin(courses, eq(courses.id, courseSubscriptions.courseId))
    .innerJoin(
      courseSubscriptionPlans,
      eq(courseSubscriptionPlans.id, courseSubscriptions.planId)
    )
    .leftJoin(organizations, eq(organizations.id, courses.organizationId))
    .where(eq(courseSubscriptions.id, courseSubscriptionId))
    .limit(1);
  if (!found?.email) return null;
  return {
    to: found.email,
    toName: found.name || undefined,
    userName: found.name || 'there',
    courseTitle: found.courseTitle,
    courseSlug: found.courseSlug,
    courseGone: found.deletedAt !== null,
    offSale: found.offSaleAt !== null,
    isSoldSo:
      found.deletedAt === null &&
      found.status === CONTENT_STATUS.PUBLISHED &&
      found.planIsSold &&
      found.planDeletedAt === null,
    orgSlug: found.orgSlug,
    orgName: found.orgName,
  };
}

/** It ended, and there is nothing to resubscribe to: the way to the space. */
export const endedForGood = (
  userId: string,
  { to, toName, userName, courseTitle, orgName }: CourseEmailContext,
  spaceUrl: string
): WebhookEmailPayload => ({
  to,
  toName,
  templateName: 'course-subscription-ended',
  category: 'transactional',
  userId,
  data: { userName, courseTitle, orgName: orgName ?? 'the space', spaceUrl },
});

/**
 * Fire-and-forget `course-no-longer-offered` email (Codex-2hxff.64). The
 * cancel never waits on it; the registry wires `sendEmailToWorker`.
 */
export type CourseOffSaleMailer = (params: {
  to: string;
  toName?: string;
  templateName: 'course-no-longer-offered';
  category: 'transactional';
  userId?: string;
  organizationId?: string | null;
  data: Record<string, string | number | boolean>;
}) => void;

/** Tell one subscriber their course is no longer offered. Never throws. */
export function tellNoLongerOffered(
  mailer: CourseOffSaleMailer,
  obs: { warn(message: string, metadata?: Record<string, unknown>): void },
  row: {
    id: string;
    userId: string;
    organizationId: string | null;
    userEmail: string | null;
    userName: string | null;
    courseTitle: string | null;
    orgName: string | null;
    currentPeriodEnd: Date;
  },
  manageUrl: string
): void {
  if (!row.userEmail) return;
  try {
    mailer({
      to: row.userEmail,
      toName: row.userName || undefined,
      templateName: 'course-no-longer-offered',
      category: 'transactional',
      userId: row.userId,
      organizationId: row.organizationId,
      data: {
        userName: row.userName || 'there',
        courseTitle: row.courseTitle || 'your course',
        orgName: row.orgName || 'the organisation',
        accessUntil: row.currentPeriodEnd.toLocaleDateString('en-GB', {
          timeZone: 'UTC',
        }),
        manageUrl,
      },
    });
  } catch (error) {
    obs.warn('Course off-sale notice: mailer threw', {
      courseSubscriptionId: row.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
