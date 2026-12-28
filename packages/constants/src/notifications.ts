/**
 * Notifications domain constants
 */

export const TEMPLATE_SCOPES = {
  GLOBAL: 'global',
  ORGANIZATION: 'organization',
  CREATOR: 'creator',
} as const;

export const TEMPLATE_STATUS = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  ARCHIVED: 'archived',
} as const;

export const EMAIL_PROVIDERS = {
  RESEND: 'resend',
  CLOUDFLARE: 'cloudflare',
  CONSOLE: 'console',
  MAILHOG: 'mailhog',
  IN_MEMORY: 'in-memory',
} as const;

export const EMAIL_SEND_STATUS = {
  PENDING: 'pending',
  SUCCESS: 'success',
  FAILED: 'failed',
  SKIPPED: 'skipped',
} as const;

const DELETED_ACCOUNT_DOMAIN = '@deleted.invalid';

/**
 * What stands in the place of a deleted account's address. One per account,
 * since the column is unique; the real address is free for a new account.
 * `.invalid` is a reserved name, so it is nobody's.
 */
export const deletedAccountEmail = (userId: string): string =>
  `deleted-${userId}${DELETED_ACCOUNT_DOMAIN}`;

/** Whether an address is a deleted account's: nothing is ever sent to one. */
export const isDeletedAccountEmail = (email: string): boolean =>
  email.toLowerCase().endsWith(DELETED_ACCOUNT_DOMAIN);
