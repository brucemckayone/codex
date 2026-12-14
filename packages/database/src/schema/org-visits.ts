/**
 * Last visit: one row per person per org (Codex-4mxee.3.1, D1 decisions 1-2).
 *
 * Kept on the server so a person's phone and laptop agree, and clearing a
 * browser does not make everything new again. Written by
 * `POST /api/user/visits/:orgId` (identity-api) on each visit to the org's
 * site; the org's "New since you were last here" counts what arrived after
 * `since_at`.
 *
 * - `last_seen_at`: the person's latest visit. Every POST sets it to now.
 * - `since_at`: the start of "new since". Null until the person has been away
 *   long enough once. A POST that comes six hours or more after
 *   `last_seen_at` is a new visit and moves it on to that `last_seen_at`; a
 *   POST within six hours is the same visit and leaves it (a lunch break does
 *   not wipe the row; the next morning does).
 * - `history_cleared_at`: when the person last pressed "Clear your history"
 *   in Your library (Codex-4mxee.7.2). Their History at this org lists only
 *   what they finished after it; nothing is deleted, so a finish after it
 *   shows again. Null until they first clear it. Set only by
 *   `POST /api/user/history/clear` (identity-api).
 *
 * No `deleted_at`: nothing removes a visit; the rows go with the person or
 * the org (`ON DELETE CASCADE`), like `organization_followers`.
 */

import {
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { organizations } from './organizations';
import { users } from './users';

export const orgVisits = pgTable(
  'org_visits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
    sinceAt: timestamp('since_at', { withTimezone: true }),
    historyClearedAt: timestamp('history_cleared_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    // One row per person per org: the upsert's conflict target, and the
    // person-scoped lookup.
    uniqueIndex('idx_unique_org_visit').on(table.userId, table.organizationId),
  ]
);

export type OrgVisitRow = typeof orgVisits.$inferSelect;
