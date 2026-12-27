/**
 * Who pays for a course by the month or the year: whoever a change of that
 * price has to reach, and whoever stands in the way of deleting the course.
 * Not whether they can go in: somebody whose payment is late, or who has paused
 * it, still has a plan that can charge them.
 *
 * Here, below every service package: the notices of a new price are written in
 * `@codex/subscription`, and the portal maker says how many there will be from
 * `@codex/access`. Neither can import the other, and the two numbers have to be
 * one.
 */
import { SUBSCRIPTION_STATUS } from '@codex/constants';
import { type SQL, sql } from 'drizzle-orm';
import { courseSubscriptions } from '../schema/course-commerce';

const PAYING = [
  SUBSCRIPTION_STATUS.ACTIVE,
  SUBSCRIPTION_STATUS.CANCELLING,
  SUBSCRIPTION_STATUS.PAST_DUE,
  SUBSCRIPTION_STATUS.PAUSED,
];

/** For a query that reads `course_subscriptions` under its own name. */
export function paysForCourse(): SQL {
  return sql`(${courseSubscriptions.status} IN (${sql.join(
    PAYING.map((status) => sql`${status}`),
    sql`, `
  )}) AND ${courseSubscriptions.endedAt} IS NULL AND ${courseSubscriptions.duplicateOfCourseSubscriptionId} IS NULL)`;
}
