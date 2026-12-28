import {
  BusinessLogicError,
  ConflictError,
  NotFoundError,
} from '@codex/service-errors';
import type { AccountPlan } from '@codex/shared-types';

export class UserNotFoundError extends NotFoundError {
  constructor(userId: string) {
    super('User not found', { userId });
  }
}

export class OrganizationNotFoundError extends NotFoundError {
  constructor(organizationId: string) {
    super('Organization not found', { organizationId });
  }
}

export class OrganizationSlugConflictError extends ConflictError {
  constructor(slug: string) {
    super('Organization slug already exists', { slug });
  }
}

export class UsernameTakenError extends ConflictError {
  constructor(username: string) {
    super('Username already taken', { username });
  }
}

/**
 * Thrown when a user tries to delete their account while still owning one or
 * more organizations. Org teardown/transfer is a separate, larger flow
 * (tracked as Codex-904q0) — until then we block and guide the owner to hand
 * off or delete their org(s) first, rather than orphaning members, content,
 * and subscribers. Maps to HTTP 422 (business rule, not a validation error).
 */
export class AccountOwnsOrganizationError extends BusinessLogicError {
  constructor(organizationNames: string[]) {
    const single = organizationNames.length === 1;
    super(
      `You still own ${single ? 'an organization' : `${organizationNames.length} organizations`} (${organizationNames.join(', ')}). Transfer ownership or delete ${single ? 'it' : 'them'} before deleting your account.`,
      { organizationNames }
    );
  }
}

const inOneList = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/**
 * Thrown when a user tries to delete their account while a plan of theirs
 * would still renew: without the account they could not sign in to stop it.
 * The message is shown as it is, so it names the plans and says what to do.
 */
export class AccountHasRenewingPlansError extends BusinessLogicError {
  constructor(plans: readonly AccountPlan[]) {
    const names = plans.map(({ name, space }) =>
      space ? `${name} at ${space.name}` : name
    );
    const isOne = names.length === 1;
    super(
      `Your account wasn't deleted. ${inOneList.format(names)} still ${isOne ? 'renews' : 'renew'}. End ${isOne ? 'it' : 'them'} first, then come back here.`,
      { code: 'ACCOUNT_HAS_RENEWING_PLANS', plans: names }
    );
  }
}

/**
 * Thrown when a user with published content or uploads tries to self-delete.
 *
 * Deleting a creator's account has unresolved downstream implications — buyers
 * of one-time purchases must retain access, subscribers must be handled, media
 * must be purged from R2, and a grace/removal window is desired. Until that
 * lifecycle is designed (tracked as a deep-investigation bead), we block
 * self-deletion for content owners so no orphaned/undesigned state reaches
 * production. Maps to HTTP 422.
 */
export class AccountHasContentError extends BusinessLogicError {
  constructor() {
    super(
      "Account deletion isn't available yet for accounts with content or uploads — buyers and subscribers of your content need a proper handoff first. Please contact support to close your account.",
      {}
    );
  }
}
