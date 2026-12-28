/**
 * Auth Worker Email Helper
 *
 * Sends transactional auth emails (verification, password reset, welcome)
 * via the notifications-api internal endpoint. Uses the template system
 * for consistent branding and audit logging.
 *
 * In development, ConsoleProvider logs emails to terminal.
 * In production, Resend delivers real emails.
 */

import {
  and,
  type Database,
  eq,
  notATestSend,
  schema,
  whereNotDeleted,
} from '@codex/database';
import { workerFetch } from '@codex/security';
import { buildServiceUrl as getServiceUrl } from '@codex/urls';
import { mayNameAccountEmails } from '@codex/validation/pure';
import { sendEmailToWorker } from '@codex/worker-utils';
import {
  confirmationLink,
  newPasswordLink,
  spaceAskedFrom,
  welcomeLinks,
} from './emailed-links';
import { LINK_HOURS } from './link-hours';
import { nameToGreet } from './names';
import type { AuthBindings } from './types';

interface SendParams {
  to: string;
  toName?: string;
  templateName: string;
  category: 'transactional' | 'marketing';
  organizationId: string | null;
  data: Record<string, string>;
}

/**
 * The space an email was asked for from, if we vouch for it
 * (`mayNameAccountEmails`): it then carries that space's name, logo and
 * colours. Null for every other space and the platform, and when it cannot be
 * read: the email somebody waits for goes out all the same, as ours. Its link
 * leads back to the space either way.
 */
async function askedFromSpace(
  env: AuthBindings,
  db: Database,
  headers: Headers | undefined
): Promise<string | null> {
  try {
    const slug = spaceAskedFrom(env.WEB_APP_URL ?? '', headers);
    if (!slug || !mayNameAccountEmails(slug)) return null;
    const { organizations } = schema;
    const [space] = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(and(eq(organizations.slug, slug), whereNotDeleted(organizations)))
      .limit(1);
    return space?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Send an email via the notifications-api internal endpoint.
 * Auth emails are awaited (not fire-and-forget) because the user
 * is waiting for the verification/reset link.
 */
async function sendViaNotificationsApi(
  env: AuthBindings,
  params: SendParams
): Promise<void> {
  const url = `${getServiceUrl('notifications', env)}/internal/send`;
  const body = JSON.stringify(params);

  try {
    const response = await workerFetch(
      url,
      { method: 'POST', body },
      env.WORKER_SHARED_SECRET
    );

    if (!response.ok) {
      // Email send failed — notifications-api audit log captures details.
      // Don't throw — email failure shouldn't block registration.
    }
  } catch {
    // Swallow network errors — notifications-api may not be running in dev
  }
}

/**
 * Send a verification email to a newly registered user. `request` is the one
 * that asked for it: it says which space they joined from.
 */
export async function sendVerificationEmail(
  env: AuthBindings,
  db: Database,
  user: { name?: string | null; email: string },
  token: string,
  request?: Request
): Promise<void> {
  await sendViaNotificationsApi(env, {
    to: user.email,
    toName: nameToGreet(user.name),
    templateName: 'email-verification',
    category: 'transactional',
    organizationId: await askedFromSpace(env, db, request?.headers),
    data: {
      userName: nameToGreet(user.name) ?? 'there',
      verificationUrl: confirmationLink(env.WEB_APP_URL ?? '', token, request),
      expiryHours: String(LINK_HOURS.confirmEmail),
    },
  });
}

/**
 * Send a password reset email. `request` is the one that asked for it: it says
 * which space they were on.
 */
export async function sendPasswordResetEmail(
  env: AuthBindings,
  db: Database,
  user: { name?: string | null; email: string },
  token: string,
  request?: Request
): Promise<void> {
  await sendViaNotificationsApi(env, {
    to: user.email,
    toName: nameToGreet(user.name),
    templateName: 'password-reset',
    category: 'transactional',
    organizationId: await askedFromSpace(env, db, request?.headers),
    data: {
      userName: nameToGreet(user.name) ?? 'there',
      resetUrl: newPasswordLink(env.WEB_APP_URL ?? '', token, request),
      expiryHours: String(LINK_HOURS.resetPassword),
    },
  });
}

/**
 * Send a password changed confirmation email. `headers` are those of the
 * request that changed it: they say which space they were on.
 */
export async function sendPasswordChangedEmail(
  env: AuthBindings,
  db: Database,
  user: { name?: string | null; email: string },
  headers?: Headers
): Promise<void> {
  await sendViaNotificationsApi(env, {
    to: user.email,
    toName: nameToGreet(user.name),
    templateName: 'password-changed',
    category: 'transactional',
    organizationId: await askedFromSpace(env, db, headers),
    data: {
      userName: nameToGreet(user.name) ?? 'there',
    },
  });
}

/**
 * Send a welcome email after first-time email verification. `request` is the
 * one that confirmed the address: it says which space they did it on.
 *
 * Fires-and-forgets via executionCtx.waitUntil so the verification response
 * is not delayed by the email send. Caller is responsible for the
 * "first-time only" guard — see wasWelcomeEmailSent below.
 */
export async function sendWelcomeEmail(
  env: AuthBindings,
  db: Database,
  executionCtx: ExecutionContext,
  user: { name?: string | null; email: string },
  request?: Request
): Promise<void> {
  sendEmailToWorker(env, executionCtx, {
    to: user.email,
    toName: nameToGreet(user.name),
    templateName: 'welcome',
    category: 'transactional',
    organizationId: await askedFromSpace(env, db, request?.headers),
    data: {
      userName: nameToGreet(user.name) ?? 'there',
      ...welcomeLinks(env.WEB_APP_URL ?? '', request),
    },
  });
}

/**
 * Returns true if the welcome email was already sent to this address.
 *
 * Dedupe key is `recipientEmail` because notifications-api always populates it
 * (creatorId is optional). Idempotent across afterEmailVerification re-fires
 * (BetterAuth retries, change-email-confirmation flow at line 207).
 *
 * Any status counts, `failed` and `pending` included: that rule is not the
 * morning readers' (`emailLogShowsSent`), and changing it is not decided. A
 * test send never counts (`notATestSend`): a creator may test-send their own
 * `welcome` template to anyone's address, and it must not cost that person
 * their real welcome email.
 */
export async function wasWelcomeEmailSent(
  db: Database,
  email: string
): Promise<boolean> {
  const existing = await db
    .select({ id: schema.emailAuditLogs.id })
    .from(schema.emailAuditLogs)
    .where(
      and(
        eq(schema.emailAuditLogs.recipientEmail, email),
        eq(schema.emailAuditLogs.templateName, 'welcome'),
        notATestSend()
      )
    )
    .limit(1);
  return existing.length > 0;
}
