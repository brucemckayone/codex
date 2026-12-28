import { Resend } from 'resend';
import { mailbox } from './mailbox';
import { refused } from './refusal';
import type {
  EmailFrom,
  EmailMessage,
  EmailProvider,
  SendFailureKind,
  SendResult,
} from './types';

type ResendErrorName = NonNullable<
  Awaited<ReturnType<Resend['emails']['send']>>['error']
>['name'];

/**
 * Resend's error names (resend.com/docs/api-reference/errors) as what they
 * mean for the next step. No answer at all is `application_error` in its
 * client. That is safe to repeat, like every other name here that is repeated,
 * because each email carries its key.
 */
const MEANING: Record<ResendErrorName, SendFailureKind> = {
  rate_limit_exceeded: 'busy',
  concurrent_idempotent_requests: 'busy',

  daily_quota_exceeded: 'service',
  monthly_quota_exceeded: 'service',
  missing_api_key: 'service',
  invalid_api_key: 'service',
  restricted_api_key: 'service',
  invalid_access: 'service',
  security_error: 'service',
  not_found: 'service',
  method_not_allowed: 'service',

  validation_error: 'message',
  missing_required_field: 'message',
  invalid_parameter: 'message',
  invalid_from_address: 'message',
  invalid_attachment: 'message',
  invalid_region: 'message',
  invalid_idempotency_key: 'message',

  application_error: 'outage',
  internal_server_error: 'outage',

  // The key was used before, for other words: that email may have gone.
  invalid_idempotent_request: 'unclear',
};

export class ResendProvider implements EmailProvider {
  readonly name = 'resend';
  private client: Resend;

  constructor(apiKey: string) {
    if (!apiKey) {
      throw new Error('Resend API key is required');
    }
    this.client = new Resend(apiKey);
  }

  async send(
    message: EmailMessage,
    from: EmailFrom,
    key?: string
  ): Promise<SendResult> {
    try {
      const { data, error } = await this.client.emails.send(
        {
          from: mailbox(from.email, from.name),
          to: mailbox(message.to, message.toName),
          subject: message.subject,
          html: message.html,
          text: message.text,
          headers: message.headers,
        },
        key ? { idempotencyKey: key } : undefined
      );

      if (error) {
        return refused(MEANING[error.name] ?? 'outage', error.name, error);
      }
      return { success: true, messageId: data?.id };
    } catch (error) {
      return refused('outage', 'thrown', error);
    }
  }
}
