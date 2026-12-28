import type {
  BrandTokenOverrides,
  PageOffer,
  PageSection,
  PageSeo,
  PortalDoc,
  PortalPictureSizes,
  PortalWords,
  SectionDesign,
} from '@codex/shared-types';
import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { content, mediaItems } from './content';
import { organizations } from './organizations';
import { users } from './users';

/**
 * Landing pages & curriculum (Landing-Page-Builder & Guided-Journeys, SPEC §4–§5).
 *
 * A **page** is generic presentation; a **course** is curriculum. A course-type
 * page binds to a course via the polymorphic `subjectType`/`subjectId` pair
 * (validated in the service layer — deliberately NO FK, so a future page type
 * can present a different subject without a schema change; HARDENING §C).
 */

/**
 * Course guide bag — the person presenting the course (SPEC §5 `courses.guide`).
 * Stored inline as jsonb rather than a join because it is 1:1 with the course
 * and never queried independently.
 */
export interface CourseGuide {
  name: string;
  bio?: string;
  portraitMediaId?: string;
  quote?: string;
}

/**
 * A page exactly as the LEGACY builder stored it, kept on the first save that
 * rewrites it in the page-kit (v2) vocabulary (Codex-61zsk review).
 *
 * The editor opens a legacy row through a read-time upgrade and saves the
 * upgraded form, and the upgrade has no v2 home for some authored content
 * (`docs/design/landing-builder/01-contract.md` Appendix A.7: `turn.points`,
 * the free-taste preview, on-frame labels, `invite.offers[].who`, sections of
 * an unknown type). Without this, one edit to such a page deletes that content
 * for good. Written once and never overwritten, so a later contract amendment
 * that gives the content a home can still restore it.
 */
export interface LegacyPageSnapshot {
  sections: unknown;
  design: unknown;
  archivedAt: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Landing pages (D1 — SPEC §4 + §4.1)
// ─────────────────────────────────────────────────────────────────────────────

export const landingPages = pgTable(
  'landing_pages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    creatorId: text('creator_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    // 'course' now; 'retreat' etc. later (D1). Stored as varchar, NOT a CHECK
    // enum, so a future page type needs no migration (forward-compat).
    pageType: varchar('page_type', { length: 30 }).notNull(),
    slug: varchar('slug', { length: 160 }).notNull(), // unique per org (partial idx, not-deleted)
    title: varchar('title', { length: 500 }).notNull(),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    featured: boolean('featured').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),

    // Polymorphic subject — 'course' → the domain object this page presents.
    // Validated in the service layer (no FK; HARDENING §C).
    subjectType: varchar('subject_type', { length: 30 }),
    subjectId: uuid('subject_id'),

    // Per-page brand overrides (D6 — inherit org brand when null) + ordered,
    // typed, toggleable sections (§4.1). Section `type` is a widenable string
    // inside the jsonb, NOT a CHECK enum (forward-compat — WP-0 interp C).
    brandOverrides: jsonb('brand_overrides').$type<BrandTokenOverrides>(),
    sections: jsonb('sections').$type<PageSection[]>().notNull().default([]),

    // The page's PRESENTATION of the journey's ways-in (§7 "one course, three
    // ways in") — which paths the sales page shows + their teaser prices in
    // pence, GBP. NOT the source of truth for access or for what a buyer is
    // charged: the authoritative one-off price is `courses.price_cents`, which
    // `updateJourneyOffer` writes in the SAME transaction that writes this bag.
    // Nullable — a page authored before pricing was set has no offer.
    offer: jsonb('offer').$type<PageOffer>(),

    // The page's LOOK — the nine design axes every section on it inherits
    // (`docs/design/journey-sections/02-axis-contract.md` A3). A section's own
    // `PageSection.design` (inside the `sections` jsonb) overrides this PER AXIS;
    // anything neither states falls to `SECTION_DESIGN_DEFAULTS`.
    //
    // NULLABLE, and yet no page should ever hold NULL: the migration that added
    // this column wrote the Candlelit bundle onto every PRE-EXISTING row in the
    // same step (so a published page cannot change appearance the moment a
    // section starts reading the axes), and `createJourney` writes the Signal
    // bundle onto every new one. Nullable is only the migration's transient
    // state plus forward-compat for a row written by an older deployment —
    // `resolveDesign` is total, so a NULL still renders coherently.
    design: jsonb('design').$type<SectionDesign>(),

    // The page's SEO / share metadata — meta title + description (and, later, a
    // share-image ref). The builder's SEO panel writes it; the public sell
    // page's `<svelte:head>` reads it from the AWAITED envelope, never from a
    // streamed promise, because it is SEO-critical.
    //
    // NULLABLE with no backfill, mirroring `offer` (migration 0081): unset is a
    // legitimate and common state — the head then derives its title from
    // `title` and its description from the course lede, exactly as it did before
    // this column existed. So there is no value to write onto existing rows, and
    // an empty `{}` would be indistinguishable from "the creator cleared it".
    seo: jsonb('seo').$type<PageSeo>(),

    // The legacy builder's `sections` + `design`, archived by the first v2
    // save ({@link LegacyPageSnapshot}). NULL for every page created in the
    // page kit, and for a legacy page nobody has edited since. Server-only:
    // no read returns it.
    legacySnapshot: jsonb('legacy_snapshot').$type<LegacyPageSnapshot>(),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('idx_landing_pages_org_id').on(table.organizationId),
    index('idx_landing_pages_creator_id').on(table.creatorId),
    index('idx_landing_pages_subject').on(table.subjectType, table.subjectId),
    index('idx_landing_pages_org_status')
      .on(table.organizationId, table.status, table.publishedAt)
      .where(sql`${table.deletedAt} IS NULL`),

    // Unique slug per org (only among non-deleted pages)
    uniqueIndex('uq_landing_pages_org_slug')
      .on(table.organizationId, table.slug)
      .where(sql`${table.deletedAt} IS NULL`),

    check(
      'check_landing_page_status',
      sql`${table.status} IN ('draft', 'published', 'archived')`
    ),
  ]
);

// ─────────────────────────────────────────────────────────────────────────────
// Courses & curriculum (SPEC §5)
// ─────────────────────────────────────────────────────────────────────────────

export const courses = pgTable(
  'courses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    creatorId: text('creator_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    slug: varchar('slug', { length: 160 }).notNull(), // unique per org
    title: varchar('title', { length: 500 }).notNull(),
    kicker: varchar('kicker', { length: 255 }),
    lede: text('lede'),

    status: varchar('status', { length: 20 }).notNull().default('draft'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    // When the course was taken off sale because its creator left the
    // organisation (status -> 'archived'; Codex-2hxff.64). Tier-derived
    // access ends at the subscriber's next renewal. Cleared on republish.
    offSaleAt: timestamp('off_sale_at', { withTimezone: true }),

    // { name, bio, portraitMediaId, quote }
    guide: jsonb('guide').$type<CourseGuide>(),

    // Still-image COVER — the base R2 key, NOT a `media_items` ref (Codex-eqh0z).
    // `media_items` is CHECK-constrained to ('video','audio'), so a poster image
    // cannot live there; this reuses the `categories.cover_image_key` convention
    // (`ImageProcessingService.processCourseCover` writes {sm,md,lg,xl}.webp
    // under the key, cards serve `md`). Each upload is a new folder named for
    // the picture's size, `courses/{id}/cover/{w}x{h}-{nonce}`, and replacing
    // or clearing a cover deletes the old one (Codex-kk9nv.5).
    coverImageKey: varchar('cover_image_key', { length: 500 }),

    // The cover drawn as an engraving, for a paper ground and a dark one: null
    // until it has been. The word names both files in the COVER'S OWN folder,
    // `{coverImageKey}/{word}-paper.webp` and `-dark.webp`, as
    // `{inks}-{8 hex}`: how it was drawn, and a nonce, so drawing it again
    // never reuses an address a browser has kept. It says nothing about any
    // other cover, so every write of `coverImageKey` clears it.
    coverEngraving: varchar('cover_engraving', { length: 40 }),

    // Still-image HERO — an UPLOADED image, the same shape as `coverImageKey`
    // above and for the same reason (Codex-490z7, contract amendment A32).
    //
    // NOT a `media_items` ref: that table is CHECK-constrained to
    // ('video','audio'), which is the entire reason this gap existed. `heroMediaId`
    // below can only ever name a VIDEO, so the "hero image" a creator picked there
    // was really that video's auto-generated poster frame — a creator who owned a
    // photograph and no film had no way to put it in the loudest section of their
    // own sales page.
    //
    // A32's fallback chain, resolved by `getCourseSellPreview`:
    //   heroImageKey (this) ?? heroMediaId's poster frame ?? the synthetic plate.
    // Uploaded outranks derived — an explicit choice beats a by-product.
    //
    // `ImageProcessingService.processCourseHero` writes {sm,md,lg,xl}.webp under
    // this key and the hero serves `lg` (it paints full-bleed, where the cover's
    // `md` serves a card). A new folder per upload, as the cover's.
    heroImageKey: varchar('hero_image_key', { length: 500 }),

    // Still-image SIGNATURE — the guide's sign-off mark, an UPLOADED image
    // (Codex-wqxv4's remaining named-slot half). Third instance of the same
    // shape as `coverImageKey` / `heroImageKey`, and the shape exists because of
    // the same constraint: `media_items` is CHECK-constrained to
    // ('video','audio'), so `signatureMediaId` below can only ever name a VIDEO
    // and the "signature" it resolves is that video's poster frame.
    //
    // A signature is a scan of ink. Nobody films one. So of the three columns
    // that CANNOT be a media ref, this was the one where the media ref was not
    // merely a compromise but useless: `guide.letter` describes signing off with
    // the guide's own mark, and until this column there was no way to put a mark
    // there at all. That is why A27 shipped `signatureMediaId` and the letter
    // still rendered only typeset text.
    //
    // The signature's ONLY source, resolved by `getCourseSellPreview`: this,
    // or nothing, and the letter signs off with the typeset name alone. Unlike
    // the hero there is no second link: `signatureMediaId`'s poster frame used
    // to stand in, and the sign-off drew that photo where a mark belongs, so
    // it was retired (Codex-61zsk.47). That column stays, unread.
    //
    // `ImageProcessingService.processCourseSignature` writes {sm,md,lg,xl}.webp
    // under this key and the letter serves `md` — a signature is a small
    // inline mark (~180px in `GuideSection`), so `lg` would be 800px of payload
    // for a 180px slot while `sm` (200px) leaves nothing for a 2x display.
    // A new folder per upload, as the cover's.
    signatureImageKey: varchar('signature_image_key', { length: 500 }),

    // A photograph of the guide, uploaded. Before it the page had only a frame
    // of the guide's video to show. Never the signature above, which is a scan
    // of ink. `ImageProcessingService.processPortalPicture` writes
    // {sm,md,lg,xl}.webp under it, in a new folder per upload, as the cover's.
    guidePictureKey: varchar('guide_picture_key', { length: 500 }),

    // Sell media — media-item refs (reuse the transcoding pipeline; §10).
    introVideoMediaId: uuid('intro_video_media_id').references(
      () => mediaItems.id,
      { onDelete: 'set null' }
    ),
    previewVideoMediaId: uuid('preview_video_media_id').references(
      () => mediaItems.id,
      { onDelete: 'set null' }
    ),
    guideVideoMediaId: uuid('guide_video_media_id').references(
      () => mediaItems.id,
      { onDelete: 'set null' }
    ),
    // Hero + signature stills (contract amendment A27, Codex-wqxv4). Same shape
    // as the three above — a `media_items` ref, `set null` on delete — because
    // `media_items` is CHECK-constrained to ('video','audio'), so the STILL these
    // two name is the item's `thumbnailKey`, resolved by `getCourseSellPreview`'s
    // `toStill` exactly as `guide.portraitMediaId` already is. Before A27 the
    // page had NO hero image slot at all, so `hero.full-bleed` / `hero.poster`
    // rendered a synthetic gradient plate and the `media` design axis was
    // meaningless on the highest-visibility section of the page.
    heroMediaId: uuid('hero_media_id').references(() => mediaItems.id, {
      onDelete: 'set null',
    }),
    // The "Signature film" — RETIRED (Codex-61zsk.47): kept, so nothing a
    // creator picked is lost, but never read for the sign-off, and no picker
    // offers it. `signatureImageKey` above is the signature's only source.
    signatureMediaId: uuid('signature_media_id').references(
      () => mediaItems.id,
      { onDelete: 'set null' }
    ),

    // One-off purchase price in pence (NULL = not sold standalone; §6/§7).
    // The course-specific subscription plan lives in course_subscription_plans.
    priceCents: integer('price_cents'),

    // ── The portal maker ──────────────────────────────────────────────────
    // What the maker publishes, kept on the course itself. All of it is empty
    // for a portal that is still drawn from its old page (`landing_pages`).
    /** Which sales page draws it; NULL is the space's first. */
    page: varchar('page', { length: 60 }),
    /** What only one page asks for, by page. Sent to visitors with the page. */
    pageChoices: jsonb('page_choices').$type<PortalDoc['choices']>(),
    words: jsonb('words').$type<PortalWords>(),
    searchWords: jsonb('search_words').$type<PortalDoc['searchWords']>(),
    pictureSizes: jsonb('picture_sizes').$type<PortalPictureSizes>(),
    onFront: boolean('on_front').notNull().default(false),
    /**
     * Taken off sale by its creator: out of every list, and still open to
     * those inside, whose monthly payments go on. NOT `off_sale_at`, which
     * says the creator left the space and ends those payments. The access
     * decision never reads this one.
     */
    saleEndedAt: timestamp('sale_ended_at', { withTimezone: true }),
    /** Its page's id before the maker: old studio links and pictures name it. */
    oldPageId: uuid('old_page_id'),
    /** Words of the old page that no page shows. For the creator only. */
    oldPageWords: jsonb('old_page_words').$type<PortalDoc['oldWords']>(),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('idx_courses_org_id').on(table.organizationId),
    index('idx_courses_creator_id').on(table.creatorId),
    index('idx_courses_org_status')
      .on(table.organizationId, table.status, table.publishedAt)
      .where(sql`${table.deletedAt} IS NULL`),

    // Unique slug per org (only among non-deleted courses)
    uniqueIndex('uq_courses_org_slug')
      .on(table.organizationId, table.slug)
      .where(sql`${table.deletedAt} IS NULL`),

    // Codex-2pryk WP-6: composite-FK target for `course_tier_access`'s N1
    // guarantee (see subscriptions.ts `uq_subscription_tiers_id_org`). `id` is
    // already unique via the PK; this redundant unique on (id, organization_id)
    // is what the composite FK referencing (id, organization_id) requires.
    uniqueIndex('uq_courses_id_org').on(table.id, table.organizationId),
    uniqueIndex('uq_courses_old_page_id')
      .on(table.oldPageId)
      .where(sql`${table.oldPageId} IS NOT NULL`),

    check(
      'check_course_status',
      sql`${table.status} IN ('draft', 'published', 'archived')`
    ),
    check(
      'check_course_price_non_negative',
      sql`${table.priceCents} IS NULL OR ${table.priceCents} >= 0`
    ),
  ]
);

/** ORDERED gates, owned by one course (SPEC §5). */
export const courseStages = pgTable(
  'course_stages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    gloss: text('gloss'),
    // A stage's own words and picture (portal round P4, Codex-4mxee.3.4):
    // `about` is "a little more" than the gloss (the save caps it at 320
    // characters); `mediaId` is one of the creator's media items, whose still
    // (or clip) the stage shows. Both optional. A deleted media item is left
    // in place and lends nothing, as the course's own media refs do.
    about: text('about'),
    mediaId: uuid('media_id').references(() => mediaItems.id, {
      onDelete: 'set null',
    }),
    // The stage's own picture, uploaded: a real picture, where `mediaId` lends
    // a frame of a film. Written by its upload alone. The curriculum's save
    // doesn't carry it, so an old tab can't undo an upload; a stage the save
    // drops gives it up. Files as the cover's: {sm,md,lg,xl}.webp under it.
    pictureKey: varchar('picture_key', { length: 500 }),
    sortOrder: integer('sort_order').notNull(), // the gate order
    /** Taken out, with all it holds: see `stage_practices.retired_at`. */
    retiredAt: timestamp('retired_at', { withTimezone: true }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('idx_course_stages_course_id').on(table.courseId),
    // Unique gate order within a course, among the stages on offer: one taken
    // out keeps its row, and must not hold its place against the next.
    uniqueIndex('uq_course_stages_course_sort')
      .on(table.courseId, table.sortOrder)
      .where(sql`${table.deletedAt} IS NULL AND ${table.retiredAt} IS NULL`),
  ]
);

/**
 * stage ⋈ content join (the concurrent practice pool of a stage). A practice IS
 * a `content` row. The space guard (content.orgId === course.orgId) is enforced
 * in the service layer via `spaceWhere` (mirrors categories-service; there is NO
 * syncContentCategories helper — HARDENING §5). Hard-delete of the association
 * is intentional (join row, not a domain row — mirrors content_categories).
 */
export const stagePractices = pgTable(
  'stage_practices',
  {
    stageId: uuid('stage_id')
      .notNull()
      .references(() => courseStages.id, { onDelete: 'cascade' }),
    contentId: uuid('content_id')
      .notNull()
      .references(() => content.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
    /** 30 seconds of it for anybody, before they buy. */
    tryIt: boolean('try_it').notNull().default(false),
    /**
     * Taken out of the portal: gone for anybody new, and kept by whoever's
     * right to the portal began before this day. The rule, for every reader,
     * is `utils/portal-practices.ts`.
     */
    retiredAt: timestamp('retired_at', { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.stageId, table.contentId] }),
    index('idx_stage_practices_content_id').on(table.contentId),
  ]
);

export const courseTestimonials = pgTable(
  'course_testimonials',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    quote: text('quote').notNull(),
    authorName: varchar('author_name', { length: 255 }).notNull(),
    authorContext: varchar('author_context', { length: 255 }),
    avatarMediaId: uuid('avatar_media_id').references(() => mediaItems.id, {
      onDelete: 'set null',
    }),
    sortOrder: integer('sort_order').notNull().default(0),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [index('idx_course_testimonials_course_id').on(table.courseId)]
);

// ─── Relations ───────────────────────────────────────────────────────────────

export const landingPagesRelations = relations(landingPages, ({ one }) => ({
  organization: one(organizations, {
    fields: [landingPages.organizationId],
    references: [organizations.id],
  }),
  creator: one(users, {
    fields: [landingPages.creatorId],
    references: [users.id],
  }),
}));

export const coursesRelations = relations(courses, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [courses.organizationId],
    references: [organizations.id],
  }),
  creator: one(users, {
    fields: [courses.creatorId],
    references: [users.id],
  }),
  stages: many(courseStages),
  testimonials: many(courseTestimonials),
}));

export const courseStagesRelations = relations(
  courseStages,
  ({ one, many }) => ({
    course: one(courses, {
      fields: [courseStages.courseId],
      references: [courses.id],
    }),
    practices: many(stagePractices),
  })
);

export const stagePracticesRelations = relations(stagePractices, ({ one }) => ({
  stage: one(courseStages, {
    fields: [stagePractices.stageId],
    references: [courseStages.id],
  }),
  content: one(content, {
    fields: [stagePractices.contentId],
    references: [content.id],
  }),
}));

export const courseTestimonialsRelations = relations(
  courseTestimonials,
  ({ one }) => ({
    course: one(courses, {
      fields: [courseTestimonials.courseId],
      references: [courses.id],
    }),
  })
);

// ─── Type Exports ────────────────────────────────────────────────────────────

export type LandingPage = typeof landingPages.$inferSelect;
export type NewLandingPage = typeof landingPages.$inferInsert;

export type Course = typeof courses.$inferSelect;
export type NewCourse = typeof courses.$inferInsert;

export type CourseStage = typeof courseStages.$inferSelect;
export type NewCourseStage = typeof courseStages.$inferInsert;

export type StagePractice = typeof stagePractices.$inferSelect;
export type NewStagePractice = typeof stagePractices.$inferInsert;

export type CourseTestimonial = typeof courseTestimonials.$inferSelect;
export type NewCourseTestimonial = typeof courseTestimonials.$inferInsert;
