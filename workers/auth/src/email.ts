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

import { and, type Database, eq, notATestSend, schema } from '@codex/database';
import { workerFetch } from '@codex/security';
import { buildServiceUrl as getServiceUrl } from '@codex/urls';
import { sendEmailToWorker } from '@codex/worker-utils';
import { confirmationLink } from './confirmation-link';
import { LINK_HOURS } from './link-hours';
import type { AuthBindings } from './types';

interface SendParams {
  to: string;
  toName?: string;
  templateName: string;
  category: 'transactional' | 'marketing';
  data: Record<string, string>;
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
  user: { name?: string | null; email: string },
  token: string,
  request?: Request
): Promise<void> {
  await sendViaNotificationsApi(env, {
    to: user.email,
    toName: user.name ?? undefined,
    templateName: 'email-verification',
    category: 'transactional',
    data: {
      userName: user.name || 'there',
      verificationUrl: confirmationLink(env.WEB_APP_URL ?? '', token, request),
      expiryHours: String(LINK_HOURS.confirmEmail),
    },
  });
}

/**
 * Send a password reset email. Its link opens the web app's own page, which
 * asks for the new password: the `url` BetterAuth offers is its own address
 * under `/api/auth`, and the web app serves nothing there.
 */
export async function sendPasswordResetEmail(
  env: AuthBindings,
  user: { name?: string | null; email: string },
  token: string
): Promise<void> {
  const resetUrl = `${env.WEB_APP_URL}/reset-password?token=${encodeURIComponent(token)}`;

  await sendViaNotificationsApi(env, {
    to: user.email,
    toName: user.name ?? undefined,
    templateName: 'password-reset',
    category: 'transactional',
    data: {
      userName: user.name || 'there',
      resetUrl,
      expiryHours: String(LINK_HOURS.resetPassword),
    },
  });
}

/**
 * Send a password changed confirmation email.
 */
export async function sendPasswordChangedEmail(
  env: AuthBindings,
  user: { name?: string | null; email: string }
): Promise<void> {
  await sendViaNotificationsApi(env, {
    to: user.email,
    toName: user.name ?? undefined,
    templateName: 'password-changed',
    category: 'transactional',
    data: {
      userName: user.name || 'there',
    },
  });
}

/**
 * Send a welcome email after first-time email verification.
 *
 * Fires-and-forgets via executionCtx.waitUntil so the verification response
 * is not delayed by the email send. Caller is responsible for the
 * "first-time only" guard — see wasWelcomeEmailSent below.
 */
export function sendWelcomeEmail(
  env: AuthBindings,
  executionCtx: ExecutionContext,
  user: { name?: string | null; email: string }
): void {
  const webAppUrl = env.WEB_APP_URL || '';

  sendEmailToWorker(env, executionCtx, {
    to: user.email,
    toName: user.name ?? undefined,
    templateName: 'welcome',
    category: 'transactional',
    data: {
      userName: user.name || 'there',
      loginUrl: `${webAppUrl}/login`,
      exploreUrl: webAppUrl,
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
