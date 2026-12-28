import type { CloudflareEmailBinding } from '@codex/shared-types';
import { oneLine } from './mailbox';
import { refused } from './refusal';
import type {
  EmailFrom,
  EmailMessage,
  EmailProvider,
  SendFailureKind,
  SendResult,
} from './types';

/**
 * Cloudflare's error codes as what they mean for the next step
 * (developers.cloudflare.com/email-service/api/send-emails/workers-api,
 * "Error codes", read 28 December 2026).
 *
 * A code that is not here is unclear, so nothing is sent again: Cloudflare has
 * no key that would keep a repeat from arriving twice.
 */
const MEANING: Record<string, SendFailureKind> = {
  E_DAILY_LIMIT_EXCEEDED: 'service',
  E_SENDER_DOMAIN_NOT_AVAILABLE: 'service',
  E_SENDER_DOMAIN_NOT_CONFIGURED: 'service',
  E_EMAIL_SENDING_NOT_READY: 'service',
  E_ACCOUNT_SUSPENDED: 'service',
  E_RECIPIENT_PLAN_RESTRICTED: 'service',
  // These two are about our binding's own limits.
  E_SENDER_NOT_VERIFIED: 'service',
  E_RECIPIENT_NOT_ALLOWED: 'service',

  E_RATE_LIMIT_EXCEEDED: 'busy',

  E_VALIDATION_ERROR: 'message',
  E_FIELD_MISSING: 'message',
  E_TOO_MANY_RECIPIENTS: 'message',
  E_TOO_MANY_ATTACHMENTS: 'message',
  E_CONTENT_TOO_LARGE: 'message',
  E_HEADER_NOT_ALLOWED: 'message',
  E_HEADER_USE_API_FIELD: 'message',
  E_HEADER_VALUE_INVALID: 'message',
  E_HEADER_VALUE_TOO_LONG: 'message',
  E_HEADER_NAME_INVALID: 'message',
  E_HEADERS_TOO_LARGE: 'message',
  E_HEADERS_TOO_MANY: 'message',
  // `send()` refuses an argument of the wrong shape with this, without a code.
  TypeError: 'message',

  // Also given when OUR address is the blocked one, which stops every email.
  E_RECIPIENT_SUPPRESSED: 'address',
  E_DELIVERY_FAILED: 'address',

  E_INTERNAL_SERVER_ERROR: 'outage',
};

const NO_CODE = 'no_code';

/**
 * The code, from wherever it survived. An error that crosses from one worker
 * to another keeps its own fields only with `enhanced_error_serialization`,
 * and nothing says whether this binding is such a crossing. So the words are
 * read too.
 */
function codeOf(error: unknown): string {
  if (typeof error !== 'object' || error === null) return NO_CODE;
  if ('code' in error && typeof error.code === 'string' && error.code) {
    return error.code;
  }
  const words = 'message' in error ? String(error.message) : '';
  const said = /\bE_[A-Z_]+\b/.exec(words)?.[0];
  if (said) return said;
  return 'name' in error && error.name === 'TypeError' ? 'TypeError' : NO_CODE;
}

/** An address with a name, or alone: an object without a name is refused. */
function address(email: string, name?: string) {
  const said = oneLine(name ?? '');
  return said ? { email, name: said } : email;
}

/** Longer than this without an answer, and we stop waiting for one. */
const ANSWER_WITHIN_MS = 10_000;

/**
 * Sends through Cloudflare Email Service, by the worker's `send_email` binding.
 *
 * "Success" means Cloudflare took the email. It can still bounce, or be
 * dropped as spam: `EmailOutcomeService` hears of that.
 */
export class CloudflareProvider implements EmailProvider {
  readonly name = 'cloudflare';

  constructor(
    private readonly binding: CloudflareEmailBinding | undefined,
    private readonly answerWithinMs = ANSWER_WITHIN_MS
  ) {}

  async send(message: EmailMessage, from: EmailFrom): Promise<SendResult> {
    if (!this.binding) {
      return refused('service', 'no_binding', 'This worker has no EMAIL');
    }

    let taken: { messageId?: string } | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      taken = await Promise.race([
        this.binding.send({
          to: address(message.to, message.toName),
          from: address(from.email, from.name),
          subject: message.subject,
          html: message.html,
          text: message.text,
          headers: message.headers,
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('No answer in time')),
            this.answerWithinMs
          );
        }),
      ]);
    } catch (error) {
      const code = codeOf(error);
      return refused(MEANING[code] ?? 'unclear', code, error);
    } finally {
      clearTimeout(timer);
    }

    // Outside the `try`: the email has gone, so nothing here may read as a
    // refusal and send it a second time.
    return { success: true, messageId: taken?.messageId };
  }
}
