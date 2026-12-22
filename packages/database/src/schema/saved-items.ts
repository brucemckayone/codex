/**
 * Saved: the pieces a person kept to come back to (Codex-4mxee.3.2, D1
 * decision 3: Saved goes with the account, so it holds on every device).
 *
 * One row per person per piece. Saving restores a removed row (clears
 * `deleted_at`, stamps `saved_at` now); removing sets `deleted_at` (soft
 * delete, never a hard delete). Written and read by content-api's
 * `/api/access/user/saved` routes, scoped by the session's user id.
 */

import { relations } from 'drizzle-orm';
import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { content } from './content';
import { users } from './users';

export const savedItems = pgTable(
  'saved_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    contentId: uuid('content_id')
      .notNull()
      .references(() => content.id, { onDelete: 'cascade' }),
    /** When it was (last) saved: the list's order, newest first. */
    savedAt: timestamp('saved_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    /** Set when the person removes it; cleared when they save it again. */
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    // One row per person per piece: the save upsert's conflict target.
    uniqueIndex('idx_unique_saved_item').on(table.userId, table.contentId),
    // The person's list, newest first.
    index('idx_saved_items_user_saved_at').on(table.userId, table.savedAt),
  ]
);

export const savedItemsRelations = relations(savedItems, ({ one }) => ({
  user: one(users, {
    fields: [savedItems.userId],
    references: [users.id],
  }),
  content: one(content, {
    fields: [savedItems.contentId],
    references: [content.id],
  }),
}));

export type SavedItemRow = typeof savedItems.$inferSelect;
