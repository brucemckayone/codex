/**
 * Account Remote Functions
 *
 * Server-side functions for account settings using SvelteKit Remote Functions.
 * Uses `form()` for progressive enhancement - works without JS, enhances with JS.
 *
 * References:
 * - Pattern: apps/web/src/lib/remote/auth.remote.ts
 * - Backend: workers/identity-api/src/routes/users.ts
 */

import { error, invalid, isRedirect, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { command, form, getRequestEvent, query } from '$app/server';
import { logger } from '$lib/observability';
import { createServerApi } from '$lib/server/api';
import { ApiError } from '$lib/server/errors';

// ─────────────────────────────────────────────────────────────────────────────
// Schemas for forms
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Profile update form schema
 *
 * Uses simple Zod types (no .transform().pipe()) so SvelteKit's form()
 * can introspect field types for the remote function export marker.
 * Empty-string → undefined conversion is handled in the form handler instead.
 */
const updateProfileFormSchema = z.object({
  displayName: z
    .string()
    .min(1, 'Display name is required')
    .max(255)
    .optional(),
  username: z
    .string()
    .min(2, 'Username must be at least 2 characters')
    .max(50, 'Username must be at most 50 characters')
    .regex(
      /^[a-z0-9-]+$/,
      'Username must be lowercase letters, numbers, and hyphens'
    )
    .optional(),
  bio: z.string().max(500).optional(),
  website: z.string().url('Invalid website URL').or(z.literal('')).optional(),
  twitter: z.string().url('Invalid Twitter URL').or(z.literal('')).optional(),
  youtube: z.string().url('Invalid YouTube URL').or(z.literal('')).optional(),
  instagram: z
    .string()
    .url('Invalid Instagram URL')
    .or(z.literal(''))
    .optional(),
});

const updateNotificationsFormSchema = z.object({
  emailMarketing: z.boolean().optional().default(false),
  emailTransactional: z.boolean().optional().default(false),
  emailDigest: z.boolean().optional().default(false),
});

// ─────────────────────────────────────────────────────────────────────────────
// Profile Update Form
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Profile update form with progressive enhancement
 *
 * Usage in Svelte:
 * ```svelte
 * <form {...updateProfileForm}>
 *   <input {...updateProfileForm.fields.displayName.as('text')} />
 *   <button disabled={updateProfileForm.pending}>Save</button>
 * </form>
 * ```
 */
export const updateProfileForm = form(
  updateProfileFormSchema,
  async (
    { displayName, username, bio, website, twitter, youtube, instagram },
    issue
  ) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);

    // Convert empty strings to undefined (form fields submit '' when blank)
    const emptyToUndef = (v: string | undefined) => (v === '' ? undefined : v);

    try {
      const response = await api.account.updateProfile({
        displayName,
        username,
        bio: emptyToUndef(bio),
        socialLinks: {
          website: emptyToUndef(website),
          twitter: emptyToUndef(twitter),
          youtube: emptyToUndef(youtube),
          instagram: emptyToUndef(instagram),
        },
      });

      await getProfile().refresh();

      return {
        success: true,
        data: response,
      };
    } catch (error) {
      // Handle field-level validation errors from the backend.
      // SvelteKit's 'invalid()' helper returns a StandardSchema issue
      // that populates the fields.issues() array in the component.
      if (error instanceof ApiError && error.status === 400) {
        // Map generic backend error to a specific field for E2E verification
        return invalid(issue.username(error.message));
      }

      return {
        success: false,
        error:
          error instanceof Error ? error.message : 'Failed to update profile',
      };
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// Notification Preferences Form
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Notification preferences update form
 *
 * Usage in Svelte:
 * ```svelte
 * <form {...updateNotificationsForm}>
 *   <input type="checkbox" {...updateNotificationsForm.fields.emailMarketing.as('checkbox')} />
 *   <button disabled={updateNotificationsForm.pending}>Save</button>
 * </form>
 * ```
 */
export const updateNotificationsForm = form(
  updateNotificationsFormSchema,
  async ({ emailMarketing, emailDigest }) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);

    try {
      // emailTransactional is intentionally NOT passed: transactional
      // emails cannot be disabled (the form surfaces the read-only
      // value to the user but the schema in @codex/validation excludes
      // the field — passing it triggers an unknown-key error).
      const response = await api.account.updateNotificationPreferences({
        emailMarketing,
        emailDigest,
      });

      await getNotificationPreferences().refresh();

      return {
        success: true,
        data: response,
      };
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : 'Failed to update preferences',
      };
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// Become Creator Form
// ─────────────────────────────────────────────────────────────────────────────

const becomeCreatorFormSchema = z.object({
  username: z
    .string()
    .min(2, 'Username must be at least 2 characters')
    .max(50, 'Username must be at most 50 characters')
    .regex(
      /^[a-z0-9-]+$/,
      'Username must be lowercase letters, numbers, and hyphens'
    ),
  bio: z.string().max(500).optional(),
  website: z.string().url('Invalid website URL').or(z.literal('')).optional(),
  twitter: z.string().url('Invalid Twitter URL').or(z.literal('')).optional(),
  youtube: z.string().url('Invalid YouTube URL').or(z.literal('')).optional(),
  instagram: z
    .string()
    .url('Invalid Instagram URL')
    .or(z.literal(''))
    .optional(),
});

/**
 * Step 1 (Essentials) of the guided onboarding wizard: upgrade the account
 * from customer to creator, then advance to the profile step.
 *
 * The role upgrade is the single one-time customer→creator transition and
 * awaits session-KV eviction, so the redirected GET sees `role='creator'` and
 * the wizard renders `?step=profile`. We do NOT leave to the studio here — the
 * wizard owns the whole identity-setup arc; the studio is only reached from the
 * finish step. Server `redirect(303)` keeps this working with JS disabled.
 * Username is required — it becomes the creator's profile URL.
 */
export const becomeCreatorForm = form(
  becomeCreatorFormSchema,
  async ({ username, bio, website, twitter, youtube, instagram }, issue) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);

    const emptyToUndef = (v: string | undefined) => (v === '' ? undefined : v);

    try {
      await api.account.upgradeToCreator({
        username,
        bio: emptyToUndef(bio) ?? undefined,
        socialLinks: {
          website: emptyToUndef(website),
          twitter: emptyToUndef(twitter),
          youtube: emptyToUndef(youtube),
          instagram: emptyToUndef(instagram),
        },
      });

      // Move the resume pointer forward so cross-device/return resume lands on
      // the profile step. Best-effort: the effective step also derives from
      // data (username present, no avatar → profile) if this bump fails.
      await api.account
        .updateCreatorOnboarding({ currentStep: 'profile' })
        .catch(() => {});

      redirect(303, '/become-creator?step=profile');
    } catch (error) {
      if (isRedirect(error)) throw error;

      if (error instanceof ApiError) {
        if (error.status === 409) {
          return invalid(issue.username('This username is already taken'));
        }
        if (error.status === 422) {
          return {
            success: false,
            error: error.message,
          };
        }
      }

      return {
        success: false,
        error:
          error instanceof Error ? error.message : 'Failed to upgrade account',
      };
    }
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// Profile Query
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Get user profile (for components)
 *
 * Usage:
 * ```svelte
 * {#await getProfile()}
 *   <p>Loading...</p>
 * {:then profile}
 *   {#if profile}
 *     <p>Welcome, {profile.name}</p>
 *   {/if}
 * {/await}
 * ```
 */
export const getProfile = query(async () => {
  const { platform, cookies } = getRequestEvent();
  const api = createServerApi(platform, cookies);

  try {
    const response = await api.account.getProfile();
    return response;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Onboarding Profile Save (wizard profile step — bio + social links)
// ─────────────────────────────────────────────────────────────────────────────

const onboardingProfileSchema = z.object({
  bio: z.string().max(500).optional(),
  website: z.string().url('Invalid website URL').or(z.literal('')).optional(),
  twitter: z.string().url('Invalid Twitter URL').or(z.literal('')).optional(),
  youtube: z.string().url('Invalid YouTube URL').or(z.literal('')).optional(),
  instagram: z
    .string()
    .url('Invalid Instagram URL')
    .or(z.literal(''))
    .optional(),
});

/**
 * Save the profile step of the onboarding wizard — bio + social links together
 * so the single `updateProfile` call carries the full social set and never
 * partially clobbers existing links. Command (not form): the wizard is
 * client-driven between steps, so progressive enhancement isn't needed here.
 */
export const saveOnboardingProfile = command(
  onboardingProfileSchema,
  async ({ bio, website, twitter, youtube, instagram }) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);
    const emptyToUndef = (v: string | undefined) => (v === '' ? undefined : v);
    const result = await api.account.updateProfile({
      bio: emptyToUndef(bio),
      socialLinks: {
        website: emptyToUndef(website),
        twitter: emptyToUndef(twitter),
        youtube: emptyToUndef(youtube),
        instagram: emptyToUndef(instagram),
      },
    });
    await getProfile().refresh();
    return result;
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// Notification Preferences Query
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Get notification preferences
 *
 * Usage:
 * ```svelte
 * {#await getNotificationPreferences()}
 *   <p>Loading...</p>
 * {:then prefs}
 *   <input type="checkbox" checked={prefs?.emailMarketing} />
 * {/await}
 * ```
 */
const getNotificationPreferences = query(async () => {
  const { platform, cookies } = getRequestEvent();
  const api = createServerApi(platform, cookies);

  try {
    const response = await api.account.getNotificationPreferences();
    return response;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return {
        emailMarketing: false,
        emailTransactional: true,
        emailDigest: false,
      };
    }
    throw error;
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Portal Session Form
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A billing portal URL we may send the browser to: a Stripe page only, so a
 * bad answer can never become an open redirect.
 */
function isStripePortalUrl(href: string): boolean {
  try {
    return new URL(href).hostname.endsWith('.stripe.com');
  } catch {
    return false;
  }
}

/**
 * Open Stripe Customer Portal
 * No user input needed — returnUrl is derived from the current page URL.
 * Redirects directly to the Stripe billing portal on success.
 * Shared by account payment and studio billing pages.
 */
export const portalSessionForm = form(z.object({}), async (_data) => {
  const { platform, cookies, url } = getRequestEvent();
  const api = createServerApi(platform, cookies);

  try {
    const result = await api.checkout.createPortalSession({
      returnUrl: url.href,
    });

    // Validate the redirect URL to prevent open redirect attacks
    if (!isStripePortalUrl(result.url)) {
      throw new Error('Invalid billing portal URL');
    }

    redirect(303, result.url);
  } catch (error) {
    if (isRedirect(error)) throw error;
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : 'Failed to open billing portal',
    };
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Billing Portal Command (for programmatic redirect)
// ─────────────────────────────────────────────────────────────────────────────

const billingPortalSchema = z.object({
  returnUrl: z.string().url(),
});

/**
 * Open Stripe Billing Portal programmatically (returns URL for client-side redirect).
 * Used by subscription management page for "Update Payment" on past_due subscriptions.
 *
 * The caller sends the browser to the URL, so it is checked as
 * `portalSessionForm` checks it: a Stripe page only (Codex-2hxff.22 WEB-06).
 */
export const openBillingPortal = command(billingPortalSchema, async (input) => {
  const { platform, cookies } = getRequestEvent();
  const api = createServerApi(platform, cookies);
  const result = await api.checkout.createPortalSession({
    returnUrl: input.returnUrl,
  });
  if (!isStripePortalUrl(result.url)) {
    logger.error('openBillingPortal: refused a non-Stripe portal URL', {
      host: hostOf(result.url),
    });
    error(502, 'Invalid billing portal URL');
  }
  return result;
});

// ─────────────────────────────────────────────────────────────────────────────
// A purchase's receipt, inside the org (Codex-4mxee.10.7)
// ─────────────────────────────────────────────────────────────────────────────

/** Most purchases Your membership's receipts read at one org. */
const ORG_PURCHASES_LIMIT = 50;

/**
 * What the user bought at one org, newest first, for Your membership's
 * receipts (Codex-4mxee.10.7): one read per page. A money read: never cached.
 */
export const listOrgPurchases = query(
  z.string().uuid(),
  async (organizationId) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);
    const page = await api.account.getPurchaseHistory(
      new URLSearchParams({
        organizationId,
        limit: String(ORG_PURCHASES_LIMIT),
      })
    );
    return page.items;
  }
);

const purchaseReceiptSchema = z.object({
  purchaseId: z.string().uuid(),
  organizationId: z.string().uuid(),
});

/**
 * Where one of the user's purchases' Stripe receipts is, read inside an org:
 * the page sends the browser there. The worker answers only for the user's
 * own purchase at that org (any other is its 404). The URL is checked as the
 * portal's is, and more strictly (https, a Stripe host), so a bad answer can
 * never become an open redirect.
 */
export const getPurchaseReceipt = query(
  purchaseReceiptSchema,
  async ({ purchaseId, organizationId }) => {
    const { platform, cookies } = getRequestEvent();
    const api = createServerApi(platform, cookies);
    const { receiptUrl } = await api.account.getPurchaseReceipt(
      purchaseId,
      organizationId
    );
    if (!isStripeReceiptUrl(receiptUrl)) {
      logger.error('getPurchaseReceipt: refused a non-Stripe receipt URL', {
        host: hostOf(receiptUrl),
      });
      error(502, 'Invalid receipt URL');
    }
    return { receiptUrl };
  }
);

/** A receipt the browser may be sent to: Stripe's, over https. */
function isStripeReceiptUrl(href: string): boolean {
  try {
    const url = new URL(href);
    return url.protocol === 'https:' && url.hostname.endsWith('.stripe.com');
  } catch {
    return false;
  }
}

/** A URL's host for a log line, never the URL itself (it can carry a token). */
function hostOf(href: string): string | undefined {
  try {
    return new URL(href).host;
  } catch {
    return undefined;
  }
}
