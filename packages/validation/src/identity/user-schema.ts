import { z } from 'zod';

import {
  createOptionalTextSchema,
  createSanitizedStringSchema,
  createSlugSchema,
  emailSchema,
  urlSchema,
  uuidSchema,
} from '../primitives';

/**
 * Username validation schema
 * - Used for creator profile URLs (e.g., codex.platform/u/username)
 * - Must be slug-safe (lowercase alphanumeric + hyphens)
 * - Maximum 50 characters
 */
export const usernameSchema = createSlugSchema(50);

/**
 * Route params for the PUBLIC creator profile read
 * (`GET /api/user/public/:username`).
 *
 * Validating the slug shape here is what keeps an unauthenticated,
 * enumerable route from turning arbitrary path input into a DB query: a
 * non-slug username is rejected by `procedure()` before the handler, so it
 * never reaches Neon and never occupies a cache slot.
 *
 * The param is `username`, NOT `id` — `procedure()`'s org resolver treats a
 * bare `:id` on an org-scoped route as the organization id, and naming route
 * slots after what they hold is the habit that avoids that whole class.
 */
export const publicProfileParamsSchema = z.object({
  username: usernameSchema,
});

/**
 * Bio validation schema
 * - Optional user biography/bio for creator profile
 * - Maximum 500 characters
 */
export const bioSchema = createOptionalTextSchema(500, 'Bio');

/**
 * Social links validation schema
 * - Optional social media and website links for creator profile
 * - All URLs must be HTTP/HTTPS
 */
export const socialLinksSchema = z
  .object({
    website: urlSchema.optional(),
    twitter: urlSchema.optional(),
    youtube: urlSchema.optional(),
    instagram: urlSchema.optional(),
  })
  .optional();

export type SocialLinks = z.infer<typeof socialLinksSchema>;

/**
 * User validation schema
 */
export const userSchema = z.object({
  email: z.string().email('Invalid email address'),
  name: z.string().min(1, 'Name is required'),
  age: z.number().min(0, 'Age must be positive').optional(),
  role: z.enum(['user', 'admin']).default('user'),
});

export type User = z.infer<typeof userSchema>;

/**
 * Login credentials schema
 */
export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export type LoginCredentials = z.infer<typeof loginSchema>;

/**
 * Update profile schema
 * Allows partial updates to user profile fields
 *
 * - displayName: User's display name (maps to users.name column)
 * - email: User's email address (requires re-verification when changed)
 * - username: Unique username for creator profile URLs
 * - bio: User biography for creator profile
 * - socialLinks: Social media and website links
 */
export const updateProfileSchema = z.object({
  displayName: createSanitizedStringSchema(1, 255, 'Display name').optional(),
  email: emailSchema.optional(),
  username: usernameSchema.optional(),
  bio: bioSchema,
  socialLinks: socialLinksSchema,
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/**
 * Upgrade to creator schema
 *
 * Used when a customer upgrades their account to become a creator.
 * Username is required (not optional) because creators need a profile URL.
 */
export const upgradeToCreatorSchema = z.object({
  username: usernameSchema,
  bio: bioSchema,
  socialLinks: socialLinksSchema,
});

export type UpgradeToCreatorInput = z.infer<typeof upgradeToCreatorSchema>;

/**
 * Delete account schema
 *
 * Self-service account deletion (soft-delete). Requires an explicit typed
 * confirmation so a stray/programmatic DELETE can never nuke an account by
 * accident — the client danger-zone dialog makes the user type "DELETE", and
 * the server enforces the same literal. Auth-method-agnostic (works for
 * email/password and future OAuth accounts, which have no password to re-enter).
 */
export const deleteAccountSchema = z.object({
  confirmation: z.literal('DELETE'),
});

export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;

/**
 * Params of `POST /api/user/visits/:orgId`, the signed-in person's visit to an
 * org's site (Codex-4mxee.3.1). The person is the session's, never a param.
 */
export const orgVisitParamsSchema = z.object({
  orgId: uuidSchema,
});

/**
 * Body of `POST /api/user/history/clear`, "Clear your history" in Your
 * library (Codex-4mxee.7.2): the org whose History to clear. The person is
 * the session's, never the body's.
 */
export const clearOrgHistorySchema = z.object({
  organizationId: uuidSchema,
});

export type ClearOrgHistoryInput = z.infer<typeof clearOrgHistorySchema>;

// Notification preferences schema is exported from './schemas/notifications.ts
// to avoid duplicate exports
