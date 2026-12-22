import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { mediaItems } from './content';
import { organizations } from './organizations';

/**
 * Hub table - exists primarily for CASCADE DELETE coordination
 * One row per organization (lazy-created on first settings access)
 */
export const platformSettings = pgTable(
  'platform_settings',
  {
    organizationId: uuid('organization_id')
      .primaryKey()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    updatedAtIdx: index('platform_settings_updated_at_idx').on(table.updatedAt),
  })
);

/**
 * Branding settings - visual identity
 */
export const brandingSettings = pgTable(
  'branding_settings',
  {
    organizationId: uuid('organization_id')
      .primaryKey()
      .references(() => platformSettings.organizationId, {
        onDelete: 'cascade',
      }),

    // Logo (store both URL and R2 path for efficient deletion)
    logoUrl: text('logo_url'),
    logoR2Path: text('logo_r2_path'),

    // Colors
    primaryColorHex: varchar('primary_color_hex', { length: 7 })
      .notNull()
      .default('#3B82F6'),
    secondaryColorHex: varchar('secondary_color_hex', { length: 7 }),
    accentColorHex: varchar('accent_color_hex', { length: 7 }),
    backgroundColorHex: varchar('background_color_hex', { length: 7 }),

    // Typography (Google Fonts family name, null = platform default)
    fontBody: varchar('font_body', { length: 50 }),
    fontHeading: varchar('font_heading', { length: 50 }),

    // Shape & density (continuous values from sliders)
    radiusValue: varchar('radius_value', { length: 10 })
      .notNull()
      .default('0.5'),
    densityValue: varchar('density_value', { length: 10 })
      .notNull()
      .default('1'),

    // Intro video (FK to media item, public HLS URL set when transcoding completes)
    introVideoMediaItemId: uuid('intro_video_media_item_id').references(
      () => mediaItems.id,
      { onDelete: 'set null' }
    ),
    introVideoUrl: text('intro_video_url'),

    // Brand Editor — Level 2 fine-tune fields
    // tokenOverrides JSON is the single source of truth for fine-tune overrides
    // (text scale, heading/body weight, shadow scale/color, heading colour,
    // shader preset, hero visibility flags, etc.). The previously broken-out
    // columns (textColorHex, shadowScale, shadowColor, textScale, headingWeight,
    // bodyWeight) were dropped in Codex-g49b4 — values were backfilled into
    // tokenOverrides JSON via migration 0059_backfill_branding_token_overrides.
    tokenOverrides: text('token_overrides'), // JSON: Record<string, string>
    darkModeOverrides: text('dark_mode_overrides'), // JSON: Partial<ThemeColors>
    // Codex-wwedk: parallel JSON column mirroring tokenOverrides for the
    // dark theme. When data-theme='dark', any key present here wins over
    // tokenOverrides; absent keys fall back to the light value via CSS.
    darkTokenOverrides: text('dark_token_overrides'), // JSON: Record<string, string | null>

    // Unused since the Org Home build (Codex-4mxee.12 took out the control
    // that wrote it, and every reader). A follow-up migration drops it after
    // that deploy: dropped in the same deploy, the old workers, which select
    // whole rows, would fail until the new ones were out (expand and contract).
    heroLayout: varchar('hero_layout', { length: 20 }).default('default'),

    // Pricing FAQ (JSON string: PricingFaqItem[])
    pricingFaq: text('pricing_faq'),

    // The Front's settings, the page that sells the org (Codex-4mxee.12.3,
    // D2 decision 1): one JSON object beside tokenOverrides, with its own
    // rules (`frontSettingsSchema` in @codex/validation). The org writes its
    // look, layouts, words, switches and quotes through the brand save; the
    // picture and poster uploads alone write `picture` and `poster`.
    front: text('front'),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    updatedAtIdx: index('branding_settings_updated_at_idx').on(table.updatedAt),
  })
);

/**
 * Contact settings - business information
 */
export const contactSettings = pgTable(
  'contact_settings',
  {
    organizationId: uuid('organization_id')
      .primaryKey()
      .references(() => platformSettings.organizationId, {
        onDelete: 'cascade',
      }),

    platformName: varchar('platform_name', { length: 100 })
      .notNull()
      .default('Codex Platform'),
    supportEmail: varchar('support_email', { length: 255 })
      .notNull()
      .default('support@example.com'),
    contactUrl: text('contact_url'),
    timezone: varchar('timezone', { length: 100 }).notNull().default('UTC'),

    // Social media URLs (optional)
    twitterUrl: text('twitter_url'),
    youtubeUrl: text('youtube_url'),
    instagramUrl: text('instagram_url'),
    tiktokUrl: text('tiktok_url'),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    updatedAtIdx: index('contact_settings_updated_at_idx').on(table.updatedAt),
  })
);

/**
 * Feature settings - toggles and capabilities
 */
export const featureSettings = pgTable(
  'feature_settings',
  {
    organizationId: uuid('organization_id')
      .primaryKey()
      .references(() => platformSettings.organizationId, {
        onDelete: 'cascade',
      }),

    enableSignups: boolean('enable_signups').notNull().default(true),
    enablePurchases: boolean('enable_purchases').notNull().default(true),
    enableSubscriptions: boolean('enable_subscriptions')
      .notNull()
      .default(false),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    updatedAtIdx: index('feature_settings_updated_at_idx').on(table.updatedAt),
  })
);

// Relations
export const platformSettingsRelations = relations(
  platformSettings,
  ({ one }) => ({
    organization: one(organizations, {
      fields: [platformSettings.organizationId],
      references: [organizations.id],
    }),
    branding: one(brandingSettings, {
      fields: [platformSettings.organizationId],
      references: [brandingSettings.organizationId],
    }),
    contact: one(contactSettings, {
      fields: [platformSettings.organizationId],
      references: [contactSettings.organizationId],
    }),
    features: one(featureSettings, {
      fields: [platformSettings.organizationId],
      references: [featureSettings.organizationId],
    }),
  })
);

export const brandingSettingsRelations = relations(
  brandingSettings,
  ({ one }) => ({
    platformSettings: one(platformSettings, {
      fields: [brandingSettings.organizationId],
      references: [platformSettings.organizationId],
    }),
  })
);

export const contactSettingsRelations = relations(
  contactSettings,
  ({ one }) => ({
    platformSettings: one(platformSettings, {
      fields: [contactSettings.organizationId],
      references: [platformSettings.organizationId],
    }),
  })
);

export const featureSettingsRelations = relations(
  featureSettings,
  ({ one }) => ({
    platformSettings: one(platformSettings, {
      fields: [featureSettings.organizationId],
      references: [platformSettings.organizationId],
    }),
  })
);

// Type exports
export type PlatformSettings = typeof platformSettings.$inferSelect;
export type NewPlatformSettings = typeof platformSettings.$inferInsert;
export type BrandingSettings = typeof brandingSettings.$inferSelect;
export type NewBrandingSettings = typeof brandingSettings.$inferInsert;
export type ContactSettings = typeof contactSettings.$inferSelect;
export type NewContactSettings = typeof contactSettings.$inferInsert;
export type FeatureSettings = typeof featureSettings.$inferSelect;
export type NewFeatureSettings = typeof featureSettings.$inferInsert;
