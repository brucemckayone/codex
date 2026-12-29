export interface EmailMessage {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text: string;
  /** Extra headers. `EmailDelivery` sets them, the same for every try. */
  headers?: Record<string, string>;
}

/**
 * What a refusal means for the next step (`EmailDelivery` decides it). Each
 * service puts its own error names into these.
 *
 * - `service`: not taken, and this service can't send now. Another can.
 * - `busy`: not taken, too fast. The same service can in a moment.
 * - `message`: not taken, because of something in what we sent.
 * - `address`: this address can't be reached. Nothing else will help.
 * - `outage`: the service says it is down. It may still have taken the email.
 * - `unclear`: no answer we can read. It may have taken the email.
 */
export type SendFailureKind =
  | 'service'
  | 'busy'
  | 'message'
  | 'address'
  | 'outage'
  | 'unclear';

export interface SendFailure {
  kind: SendFailureKind;
  /** The service's own name for it, for our log. */
  code: string;
}

export interface SendResult {
  success: boolean;
  messageId?: string;
  /** In words, for our log. Without any address in it. */
  error?: string;
  /** Set beside `error` by a service that says why. */
  failure?: SendFailure;
  /** Set when email was skipped (e.g., user opted out of this category) */
  skipped?: string;
}

export interface EmailProvider {
  /** Provider name for logging */
  readonly name: string;

  /**
   * Send an email. A refusal is returned, never thrown.
   *
   * `key` names this one email. A service that knows such keys sends it once,
   * however often it is asked.
   */
  send(
    message: EmailMessage,
    from: EmailFrom,
    key?: string
  ): Promise<SendResult>;
}

export interface EmailFrom {
  email: string;
  name?: string;
}
