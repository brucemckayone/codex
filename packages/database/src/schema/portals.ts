import type { PortalDoc } from '@codex/shared-types';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { courses } from './journeys';
import { organizations } from './organizations';
import { users } from './users';

/**
 * What the portal maker keeps beside a portal: the draft its creator is
 * writing, and the addresses it has left behind.
 */

/**
 * A portal as its creator is writing it, whole, at most one row a portal.
 *
 * A table of its own, so that nothing a visitor or a member asks for can ever
 * read a draft: who may open a practice is worked out from `stage_practices`
 * as it stands.
 *
 * The row stays when the draft goes: `doc` is emptied at a publish, or when
 * the creator throws it away, and `rev` goes on counting. A number used twice
 * would let a stale tab save over a newer draft.
 */
export const portalDrafts = pgTable(
  'portal_drafts',
  {
    courseId: uuid('course_id')
      .primaryKey()
      .references(() => courses.id, { onDelete: 'cascade' }),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    /** NULL when nothing waits. */
    doc: jsonb('doc').$type<PortalDoc>(),
    /** Goes up with every save, publish and thrown-away draft. */
    rev: integer('rev').notNull().default(0),
    /** The `rev` the live portal was published from. */
    publishedRev: integer('published_rev'),
    /** How many changes wait, as the maker counted them. */
    changes: integer('changes').notNull().default(0),
    savedBy: text('saved_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    savedAt: timestamp('saved_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('idx_portal_drafts_org_id').on(table.organizationId),
    check(
      'check_portal_draft_numbers',
      sql`${table.rev} >= 0 AND ${table.changes} >= 0 AND (${table.publishedRev} IS NULL OR ${table.publishedRev} <= ${table.rev})`
    ),
  ]
);

/**
 * Addresses a portal had and has no more. Each leads on to the portal, and so
 * to whatever its address is now, after any number of changes.
 *
 * One portal an address in a space. An address in here isn't given to another
 * portal while the one it belongs to is there.
 */
export const portalAddresses = pgTable(
  'portal_addresses',
  {
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    slug: varchar('slug', { length: 160 }).notNull(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.organizationId, table.slug] }),
    index('idx_portal_addresses_course_id').on(table.courseId),
  ]
);

export type PortalDraft = typeof portalDrafts.$inferSelect;
export type NewPortalDraft = typeof portalDrafts.$inferInsert;
export type PortalAddress = typeof portalAddresses.$inferSelect;
