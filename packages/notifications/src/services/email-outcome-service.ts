import { EMAIL_SEND_STATUS } from '@codex/constants';
import { schema } from '@codex/database';
import { BaseService } from '@codex/service-errors';
import type { CloudflareEmailEvent } from '@codex/validation';
import { and, between, eq, inArray, ne, sql } from 'drizzle-orm';

/** How long after an email was taken its bad news is still looked for. */
const LOOK_BACK_MS = 3 * 24 * 60 * 60 * 1000;
/** Two clocks: the event's and ours. */
const CLOCKS_APART_MS = 60 * 1000;

const log = schema.emailAuditLogs;
type LogRow = typeof log.$inferSelect;

/** What became of the news: whose row it was, and whether it was marked. */
export type OutcomeNoted = 'marked' | 'already_failed' | 'complaint' | 'no_row';

/**
 * What Cloudflare says of an email AFTER it took it.
 *
 * `send()` answers before the email is delivered. Afterwards it can bounce, or
 * be dropped as spam, and only an event says so. Without this our log would go
 * on saying it was sent.
 *
 * It marks the log and reports. It sends nothing again: the body is not kept,
 * and a second try to a dead address hurts every later email.
 */
export class EmailOutcomeService extends BaseService {
  async note(event: CloudflareEmailEvent): Promise<OutcomeNoted> {
    const news = {
      event: event.type,
      reason: reasonOf(event),
      providerMessageId: event.payload.messageId,
    };

    const row = await this.rowOf(event);
    if (!row) {
      this.obs.error('An email was not delivered, and no row fits it', news);
      return 'no_row';
    }
    const about = {
      ...news,
      emailLogId: row.id,
      templateName: row.templateName,
      organizationId: row.organizationId ?? 'none',
    };

    // They have it, and called it spam. So it stays a sent email.
    if (event.type === 'cf.email.sending.message.complained') {
      this.obs.warn('An email was marked as spam by its reader', about);
      return 'complaint';
    }

    const marked = await this.db
      .update(log)
      .set({
        status: EMAIL_SEND_STATUS.FAILED,
        error: `Not delivered: ${news.reason}`,
        updatedAt: new Date(),
      })
      .where(and(eq(log.id, row.id), ne(log.status, EMAIL_SEND_STATUS.FAILED)))
      .returning();
    // The queue may tell us twice.
    if (marked.length === 0) return 'already_failed';

    this.obs.error('An accepted email was not delivered', about);
    return 'marked';
  }

  /**
   * The one row this is about: by the message number, else by address and
   * time. Cloudflare's pages do not say that an event's number is the one
   * `send()` gave. Where two rows fit, neither is taken: a wrong mark would
   * say of a good email that it never came.
   */
  private async rowOf({
    payload,
    metadata,
  }: CloudflareEmailEvent): Promise<LogRow | undefined> {
    const number = payload.messageId.replace(/^<|>$/g, '');
    const byNumber = await this.onlyRow(
      inArray(log.messageId, [number, `<${number}>`])
    );
    if (byNumber) return byNumber;

    const at = metadata.eventTimestamp.getTime();
    return this.onlyRow(
      and(
        eq(sql`lower(${log.recipientEmail})`, payload.recipient.toLowerCase()),
        between(
          log.createdAt,
          new Date(at - LOOK_BACK_MS),
          new Date(at + CLOCKS_APART_MS)
        )
      )
    );
  }

  /** The row that fits, when exactly one of Cloudflare's emails does. */
  private async onlyRow(
    fits: ReturnType<typeof and>
  ): Promise<LogRow | undefined> {
    const rows = await this.db
      .select()
      .from(log)
      .where(and(eq(log.service, 'cloudflare'), fits))
      .limit(2);
    return rows.length === 1 ? rows[0] : undefined;
  }
}

/**
 * Why, in codes alone. The mail server's own sentence often repeats the
 * address, so it is left where it is: in Cloudflare's activity log.
 */
function reasonOf({ type, payload }: CloudflareEmailEvent): string {
  const { bounce, rejection, failure, delivery } = payload;
  return [
    type.split('.').at(-1),
    bounce?.type,
    bounce?.classification,
    rejection?.party,
    rejection?.reason,
    failure?.reason,
    delivery?.smtpStatusCode,
    delivery?.smtpEnhancedStatusCode,
  ]
    .filter(Boolean)
    .join(' ');
}
