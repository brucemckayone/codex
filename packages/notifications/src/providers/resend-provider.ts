import { Resend } from 'resend';
import { mailbox } from './mailbox';
import type {
  EmailFrom,
  EmailMessage,
  EmailProvider,
  SendResult,
} from './types';

export class ResendProvider implements EmailProvider {
  readonly name = 'resend';
  private client: Resend;

  constructor(apiKey: string) {
    if (!apiKey) {
      throw new Error('Resend API key is required');
    }
    this.client = new Resend(apiKey);
  }

  async send(message: EmailMessage, from: EmailFrom): Promise<SendResult> {
    try {
      const result = await this.client.emails.send({
        from: mailbox(from.email, from.name),
        to: mailbox(message.to, message.toName),
        subject: message.subject,
        html: message.html,
        text: message.text,
      });

      if (result.error) {
        return {
          success: false,
          error: result.error.message,
        };
      }

      return {
        success: true,
        messageId: result.data?.id ?? undefined,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}
