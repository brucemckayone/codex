import type {
  BrandingSettingsResponse,
  ContactSettingsResponse,
  FeatureSettingsResponse,
} from '@codex/shared-types';
import { z } from 'zod';
import {
  densityValueSchema,
  fontNameSchema,
  hexColorSchema,
  radiusValueSchema,
  timezoneSchema,
  urlSchema,
} from '../primitives';
import { tokenOverridesJsonSchema } from './brand-tokens';
import { frontJsonSchema } from './front';

/**
 * Platform Settings Validation Schemas
 *
 * Security-focused validation for platform branding, contact, and feature settings.
 * Aligned with database schema at packages/database/src/schema/settings.ts
 *
 * Key Security Principles:
 * 1. XSS Prevention: Hex color validation prevents injection
 * 2. Input Length Limits: Match database constraints exactly
 * 3. URL Validation: Uses urlSchema (HTTP/HTTPS only)
 * 4. Type Safety: Export inferred types for use across application
 */

// ============================================================================
// Logo Validation Constants
// ============================================================================

/**
 * Allowed MIME types for logo uploads
 * Only common web-safe image formats
 */
import { FILE_SIZES, MIME_TYPES } from '@codex/constants';

export type AllowedLogoMimeType =
  | typeof MIME_TYPES.IMAGE.PNG
  | typeof MIME_TYPES.IMAGE.JPEG
  | typeof MIME_TYPES.IMAGE.WEBP
  | typeof MIME_TYPES.IMAGE.SVG;

export const ALLOWED_LOGO_MIME_TYPES = [
  MIME_TYPES.IMAGE.PNG,
  MIME_TYPES.IMAGE.JPEG,
  MIME_TYPES.IMAGE.WEBP,
  MIME_TYPES.IMAGE.SVG,
] as const;

/**
 * Maximum logo file size: 5MB
 */
export const MAX_LOGO_FILE_SIZE_BYTES = FILE_SIZES.LOGO_MAX_BYTES;

/**
 * Logo MIME type validation
 */
export const logoMimeTypeSchema = z.enum(ALLOWED_LOGO_MIME_TYPES);

// ============================================================================
// Pricing FAQ Schemas
// ============================================================================

/**
 * Single pricing FAQ item
 */
export const pricingFaqItemSchema = z.object({
  id: z.string().uuid('FAQ item must have a valid UUID'),
  question: z
    .string()
    .trim()
    .min(1, 'Question is required')
    .max(200, 'Question must be 200 characters or less'),
  answer: z
    .string()
    .trim()
    .min(1, 'Answer is required')
    .max(2000, 'Answer must be 2000 characters or less')
    .refine((str) => !/<[^>]*>/g.test(str), 'Answer cannot contain HTML tags'),
  order: z.number().int().min(0, 'Order must be non-negative'),
});

/**
 * Array of FAQ items (max 20 per org, unique order values)
 */
export const pricingFaqSchema = z
  .array(pricingFaqItemSchema)
  .max(20, 'Maximum 20 FAQ items allowed')
  .refine((items) => {
    const orders = items.map((i) => i.order);
    return new Set(orders).size === orders.length;
  }, 'Each FAQ item must have a unique order value');

export type PricingFaqItem = z.infer<typeof pricingFaqItemSchema>;

// ============================================================================
// Hero Layout
// ============================================================================

/**
 * Supported hero layout variants.
 *
 * SINGLE SOURCE OF TRUTH — consumed by:
 *   - updateBrandingSchema (this file) via z.enum(HERO_LAYOUTS)
 *   - updateBrandingCommandSchema in apps/web/src/lib/remote/branding.remote.ts
 *   - BrandEditorMount.svelte save payload cast via the HeroLayout type
 *   - BrandEditorHeaderLayout.svelte LAYOUTS array (narrowed to HeroLayout keys)
 *
 * Adding a new layout = add it here; every Zod schema and TS cast picks it up.
 */
export const HERO_LAYOUTS = [
  'default',
  'centered',
  'logo-hero',
  'minimal',
  'split',
  'magazine',
  'asymmetric',
  'portrait',
  'gallery',
  'stacked',
] as const;

export type HeroLayout = (typeof HERO_LAYOUTS)[number];

// ============================================================================
// Topics Style
// ============================================================================

/**
 * How the org landing's topic selector renders inside "Browse everything":
 * one filter bar of chips, shader windows, or a front page per topic.
 *
 * Stored as a KEY inside the branding `tokenOverrides` JSON (like the
 * `hero-hide-*` toggles), not a column. Nothing on the server limits that
 * map's keys or values, so every reader whitelists against this list and
 * falls back to DEFAULT_TOPICS_STYLE.
 *
 * SINGLE SOURCE OF TRUTH — consumed by:
 *   - apps/web/src/lib/brand-editor/topics-style.ts (resolveTopicsStyle)
 *   - BrandEditorTopics.svelte (the studio picker's cards)
 */
export const TOPICS_STYLES = ['bar', 'windows', 'channels'] as const;

export type TopicsStyle = (typeof TOPICS_STYLES)[number];

/** The style an org gets until it picks one, and for any unknown value. */
export const DEFAULT_TOPICS_STYLE: TopicsStyle = 'bar';

/** The tokenOverrides key the style is stored under. */
export const TOPICS_STYLE_KEY = 'topics-style';

// ============================================================================
// Card Style
// ============================================================================

/**
 * The one card style every card on an org's public site draws in (Codex-7104r):
 * content, portal and creator cards alike. 'today' is the platform's own card
 * markup; every other id is a stylesheet of the same name under
 * apps/web/src/lib/styles/card-styles/, drawn on StyledCard's one markup.
 *
 * Stored as a KEY inside the branding `tokenOverrides` JSON, like
 * TOPICS_STYLE_KEY. Nothing on the server limits that map's values, so every
 * reader whitelists against this list and falls back to DEFAULT_CARD_STYLE.
 * The order is the brand editor's picker order, exactly as it draws them:
 * the groups in turn, Today (the baseline) last. Its keyboard moves through
 * this list, so Home and End land on the first and last option shown.
 *
 * SINGLE SOURCE OF TRUTH — consumed by:
 *   - apps/web/src/lib/card-styles/ (the resolver, the dial registry, the
 *     stylesheet map and its CSS guard test)
 *   - BrandEditorCards.svelte (the studio picker)
 */
export const CARD_STYLES = [
  'glass-sheet',
  'frost',
  'floating-sheet',
  'prism',
  'stained',
  'smoke',
  'clear-glass',
  'cinema',
  'album',
  'aurora',
  'duotone',
  'editorial',
  'gallery-mat',
  'index',
  'pass',
  'soft',
  'tonal',
  'bento',
  'hard-shadow',
  'today',
] as const;

export type CardStyle = (typeof CARD_STYLES)[number];

/** The style an org gets until it picks one, and for any unknown value. */
export const DEFAULT_CARD_STYLE: CardStyle = 'today';

/** The tokenOverrides key the style is stored under. */
export const CARD_STYLE_KEY = 'card-style';

/**
 * Prefix of a card style's dial keys: `card-dial-<style>-<dial>`, one set per
 * style so each keeps its own tuning while an org compares them. The values
 * are option ids or plain numbers (never CSS); the web app's dial registry
 * whitelists and clamps them on read.
 */
export const CARD_DIAL_KEY_PREFIX = 'card-dial-';

// ============================================================================
// Focus and lead (round B3, D1 need 13; Codex-4mxee.12.3)
// ============================================================================

/**
 * What the org mainly makes. It shapes the Home for the people inside (the
 * order of its rows) and bends the Front once: a portals-first org shows its
 * portal straight after the first screen.
 *
 * Stored as a KEY inside the branding `tokenOverrides` JSON, beside
 * CARD_STYLE_KEY, and kept out of the CSS by name (`css-injection.ts`).
 * Nothing on the server limits that map's values, so every reader whitelists
 * against this list and falls back to DEFAULT_FOCUS.
 */
export const FOCUSES = ['mixed', 'watch', 'listen', 'read', 'portals'] as const;
export type Focus = (typeof FOCUSES)[number];
export const DEFAULT_FOCUS: Focus = 'mixed';
export const FOCUS_KEY = 'org-focus';

/**
 * What the Front's first screen opens with. An org that picks none gets the
 * one its focus suggests (LEAD_FOR); a lead that needs what the org has not
 * got (a free piece, a portal, three subjects with pictures, a person) falls
 * back to the idea when the page is drawn.
 */
export const LEADS = ['idea', 'work', 'portal', 'subjects', 'person'] as const;
export type Lead = (typeof LEADS)[number];
export const LEAD_FOR: Record<Focus, Lead> = {
  mixed: 'idea',
  watch: 'work',
  listen: 'work',
  read: 'work',
  portals: 'portal',
};
export const LEAD_KEY = 'front-lead';

// ============================================================================
// Domain Schemas
// ============================================================================

/**
 * Update Branding Settings Input
 * Used for PUT /api/settings/branding
 */
export const updateBrandingSchema = z.object({
  primaryColorHex: hexColorSchema.optional(),
  secondaryColorHex: hexColorSchema.nullable().optional(),
  accentColorHex: hexColorSchema.nullable().optional(),
  backgroundColorHex: hexColorSchema.nullable().optional(),
  fontBody: fontNameSchema.nullable().optional(),
  fontHeading: fontNameSchema.nullable().optional(),
  radiusValue: radiusValueSchema.optional(),
  densityValue: densityValueSchema.optional(),
  // Brand Editor fine-tune fields — text/heading/body weight, shadow scale/color,
  // and heading colour are stored as keys inside tokenOverrides JSON. The
  // previously broken-out columns were dropped in Codex-g49b4.
  // A JSON object string; each entry must stay inside its own CSS declaration
  // (Codex-403d3, see tokenOverridesJsonSchema).
  tokenOverrides: tokenOverridesJsonSchema,
  darkModeOverrides: z.string().nullable().optional(), // JSON string: Partial<ThemeColors>
  // Codex-wwedk: dark-theme tokenOverrides JSON, parallel to tokenOverrides.
  darkTokenOverrides: tokenOverridesJsonSchema,
  heroLayout: z.enum(HERO_LAYOUTS).optional(),
  pricingFaq: z.union([z.literal(null), z.string().min(1)]).optional(),
  // The Front's settings (Codex-4mxee.12.3): a JSON object string, the org's
  // part only. Its picture and poster are written by their own uploads.
  front: frontJsonSchema,
});

export type UpdateBrandingInput = z.infer<typeof updateBrandingSchema>;

/**
 * Update Contact Settings Input
 * Used for PUT /api/settings/contact
 */
export const updateContactSchema = z.object({
  platformName: z
    .string()
    .trim()
    .min(1, 'Platform name is required')
    .max(100, 'Platform name must be 100 characters or less')
    .optional(),
  supportEmail: z.string().email('Invalid email format').optional(),
  contactUrl: urlSchema.nullable().optional(),
  timezone: timezoneSchema.optional(),
  // Social media URLs (optional, nullable)
  twitterUrl: urlSchema.nullable().optional(),
  youtubeUrl: urlSchema.nullable().optional(),
  instagramUrl: urlSchema.nullable().optional(),
  tiktokUrl: urlSchema.nullable().optional(),
});

export type UpdateContactInput = z.infer<typeof updateContactSchema>;

/**
 * Update Feature Settings Input
 * Used for PUT /api/settings/features
 */
export const updateFeaturesSchema = z.object({
  enableSignups: z.boolean().optional(),
  enablePurchases: z.boolean().optional(),
  enableSubscriptions: z.boolean().optional(),
});

export type UpdateFeaturesInput = z.infer<typeof updateFeaturesSchema>;

// ============================================================================
// Response Schemas (for type inference)
// ============================================================================

/**
 * Branding settings response shape
 * Explicitly typed to match BrandingSettingsResponse (logoUrl is required but nullable)
 */
export const brandingSettingsSchema: z.ZodType<BrandingSettingsResponse> = z
  .object({
    logoUrl: z.string().url('Invalid URL format').nullable(),
    primaryColorHex: hexColorSchema,
    secondaryColorHex: hexColorSchema.nullable(),
    accentColorHex: hexColorSchema.nullable(),
    backgroundColorHex: hexColorSchema.nullable(),
    fontBody: z.string().nullable(),
    fontHeading: z.string().nullable(),
    radiusValue: z.number(),
    densityValue: z.number(),
    introVideoMediaItemId: z.string().uuid().nullable(),
    tokenOverrides: z.string().nullable(),
    darkModeOverrides: z.string().nullable(),
    darkTokenOverrides: z.string().nullable(),
    heroLayout: z.string(),
    pricingFaq: z.string().nullable(),
    front: z.string().nullable(),
  })
  .pipe(
    z.object({
      logoUrl: z.string().url().nullable(),
      primaryColorHex: z.string(),
      secondaryColorHex: z.string().nullable(),
      accentColorHex: z.string().nullable(),
      backgroundColorHex: z.string().nullable(),
      fontBody: z.string().nullable(),
      fontHeading: z.string().nullable(),
      radiusValue: z.number(),
      densityValue: z.number(),
      introVideoMediaItemId: z.string().uuid().nullable(),
      tokenOverrides: z.string().nullable(),
      darkModeOverrides: z.string().nullable(),
      darkTokenOverrides: z.string().nullable(),
      heroLayout: z.string(),
      pricingFaq: z.string().nullable(),
      front: z.string().nullable(),
    })
  );

/**
 * Contact settings response shape
 */
export const contactSettingsSchema = z.object({
  platformName: z.string(),
  supportEmail: z.string(),
  contactUrl: z.string().nullable(),
  timezone: z.string(),
  // Social media URLs (optional and nullable)
  twitterUrl: z.string().nullable().optional(),
  youtubeUrl: z.string().nullable().optional(),
  instagramUrl: z.string().nullable().optional(),
  tiktokUrl: z.string().nullable().optional(),
});

/**
 * Feature settings response shape
 */
export const featureSettingsSchema = z.object({
  enableSignups: z.boolean(),
  enablePurchases: z.boolean(),
  enableSubscriptions: z.boolean(),
});

/**
 * All settings combined response shape
 */
export const allSettingsSchema = z.object({
  branding: brandingSettingsSchema,
  contact: contactSettingsSchema,
  features: featureSettingsSchema,
});

// ============================================================================
// Defaults (returned when no settings exist)
// ============================================================================

/**
 * Default branding settings
 * Used when organization has no branding_settings row
 */
export const DEFAULT_BRANDING: BrandingSettingsResponse = {
  logoUrl: null,
  primaryColorHex: '#3B82F6',
  secondaryColorHex: null,
  accentColorHex: null,
  backgroundColorHex: null,
  fontBody: null,
  fontHeading: null,
  radiusValue: 0.5,
  introVideoMediaItemId: null,
  tokenOverrides: null,
  darkModeOverrides: null,
  darkTokenOverrides: null,
  heroLayout: 'default',
  densityValue: 1,
  pricingFaq: null,
  front: null,
};

/**
 * Default contact settings
 * Used when organization has no contact_settings row
 */
export const DEFAULT_CONTACT: ContactSettingsResponse = {
  platformName: 'Codex Platform',
  supportEmail: 'support@example.com',
  contactUrl: null,
  timezone: 'UTC',
  // Social media URLs (null by default)
  twitterUrl: null,
  youtubeUrl: null,
  instagramUrl: null,
  tiktokUrl: null,
} as const;

/**
 * Default feature settings
 * Used when organization has no feature_settings row
 */
export const DEFAULT_FEATURES: FeatureSettingsResponse = {
  enableSignups: true,
  enablePurchases: true,
  enableSubscriptions: false,
} as const;

// ============================================================================
// Intro Video
// ============================================================================

/**
 * Link an existing media item as the org's intro video
 */
export const linkIntroVideoSchema = z.object({
  mediaItemId: z.string().uuid(),
});

export type LinkIntroVideoInput = z.infer<typeof linkIntroVideoSchema>;
