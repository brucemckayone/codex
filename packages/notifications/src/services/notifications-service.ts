import {
  EMAIL_SEND_STATUS,
  isDeletedAccountEmail,
  PLATFORM_NAME,
  PLATFORM_SUPPORT_EMAIL,
} from '@codex/constants';
import { schema, TEST_SEND_METADATA } from '@codex/database';
import { BaseService } from '@codex/service-errors';
import { z } from '@codex/validation';
import { eq } from 'drizzle-orm';
import {
  InternalServiceError,
  TemplateNotFoundError,
  ValidationError,
} from '../errors';
import type { EmailFrom, SendResult } from '../providers/types';
import { TemplateRepository } from '../repositories/template-repository';
import {
  emptyPicturesToWords,
  getAllowedTokens,
  getTokensThatMayRenderBlank,
  renderTemplate,
} from '../templates/renderer';
import type {
  EmailCategory,
  NotificationsServiceConfig,
  TemplateData,
} from '../types';
import { validateTemplateData } from '../validation/template-validation';
import { EmailDelivery } from './email-delivery';
import { Letterheads } from './letterhead';
import { loggedData } from './logged-data';
import { NotificationPreferencesService } from './notification-preferences-service';

const SEND_REFUSED = 'Email provider reported failure';

interface SendEmailParams {
  to: string;
  toName?: string;
  templateName: string;
  data: TemplateData;
  organizationId?: string | null;
  creatorId?: string | null;
  locale?: string;
  replyTo?: string;
  /** Email category for preference checking */
  category?: EmailCategory;
  /** User ID for preference lookup (skip check if undefined) */
  userId?: string;
  /**
   * A template test send: the email renders with the caller's data, but
   * the email log records only `TEST_SEND_METADATA` (`@codex/database`,
   * beside the readers' `notATestSend`), `{"testSend":true}`. Set by the test-send
   * route alone, never from anything the caller sends. That data is the
   * caller's own, and the sweeps read the log's metadata for their own
   * bookkeeping keys (`agreementId`, `feeNoticeId`, `priceMoveId`), so a
   * test send carrying them must never read as a real send.
   */
  testSend?: boolean;
}

export class NotificationsService extends BaseService {
  private readonly delivery: EmailDelivery;
  private readonly templateRepository: TemplateRepository;
  private readonly preferencesService: NotificationPreferencesService;
  private readonly defaultFrom: EmailFrom;
  private readonly letterheads: Letterheads;

  constructor(config: NotificationsServiceConfig) {
    super(config);
    this.templateRepository = new TemplateRepository(this.db);
    this.preferencesService = new NotificationPreferencesService({
      db: this.db,
      environment: this.environment,
    });
    this.letterheads = new Letterheads({
      db: this.db,
      obs: this.obs,
      contentApiUrl: config.contentApiUrl ?? '',
      defaults: {
        platformName: config.defaults?.platformName || PLATFORM_NAME,
        primaryColor: config.defaults?.primaryColor || '#000000',
        secondaryColor: config.defaults?.secondaryColor || '#ffffff',
        supportEmail: config.defaults?.supportEmail || PLATFORM_SUPPORT_EMAIL,
        logoUrl: config.defaults?.logoUrl || '',
      },
    });

    if (!config.emailProvider) {
      throw new ValidationError('EmailProvider is required', {
        field: 'emailProvider',
      });
    }
    this.delivery = new EmailDelivery({
      standing: config.emailProvider,
      cloudflare: config.cloudflare,
      obs: this.obs,
    });

    this.defaultFrom = {
      email: config.fromEmail || 'noreply@revelations.studio',
      name: config.fromName || PLATFORM_NAME,
    };
  }

  /**
   * Send an email using a template
   *
   * Orchestrates the entire email sending process:
   * 1. Validates input (including checking for valid email format)
   * 2. Resolves and validates the template
   * 3. Resolves branding (with caching)
   * 4. Renders content (subject, html, text) with XSS protection
   * 5. Logs the email, hands it to a mail service (`EmailDelivery`), and logs
   *    what came of it
   *
   * @throws {ValidationError} If input is invalid
   * @throws {TemplateNotFoundError} If template doesn't exist
   * @throws {InternalServiceError} If no mail service took it
   */
  async sendEmail(params: SendEmailParams): Promise<SendResult> {
    const { to, toName, templateName, data, organizationId, creatorId } =
      params;
    // What the email log keeps of the data: only the marker for a test send.
    const kept = params.testSend ? TEST_SEND_METADATA : loggedData(data);

    // Defensive email validation (API layer also validates, but services should be defensive)
    const emailSchema = z.string().email();
    const validEmail = emailSchema.safeParse(to);
    if (!validEmail.success) {
      this.obs.warn('Invalid email address provided', {
        email: '[REDACTED]', // Security: Do not log invalid emails as they might be malicious payloads
        templateName,
      });
      throw new ValidationError('Invalid email address', {
        errors: validEmail.error.issues,
      });
    }

    // Nobody is behind a deleted account's address. What it left running still
    // ends in its own time, and the letters about that come here all the same.
    if (isDeletedAccountEmail(to)) {
      this.obs.info('Email skipped: its account was deleted', { templateName });
      return { success: false, skipped: 'account_deleted' };
    }

    // 0. Check notification preferences (skip for transactional or when userId unknown)
    if (
      params.category &&
      params.category !== 'transactional' &&
      params.userId
    ) {
      const optedOut = await this.preferencesService.hasOptedOut(
        params.userId,
        params.category
      );
      if (optedOut) {
        this.obs.info('Email skipped due to user opt-out', {
          templateName,
          category: params.category,
        });

        await this.db.insert(schema.emailAuditLogs).values({
          templateName,
          recipientEmail: to,
          organizationId: organizationId || null,
          creatorId: creatorId || null,
          status: EMAIL_SEND_STATUS.SKIPPED,
          metadata: JSON.stringify({
            ...kept,
            skipReason: 'opted_out',
            category: params.category,
          }),
        });

        return { success: false, skipped: 'opted_out' };
      }
    }

    // 1. Resolve Template
    const template = await this.templateRepository.findTemplate(
      templateName,
      organizationId,
      creatorId
    );

    if (!template) {
      throw new TemplateNotFoundError(templateName);
    }

    // 2. Validate template data
    const validatedData = validateTemplateData(template.name, data);

    // 3. Who it is from, and how it looks
    const letterhead = await this.letterheads.of(template.name, organizationId);

    // 4. Render Template
    const mergedData = { ...letterhead.tokens, ...validatedData };
    const allowedTokens = getAllowedTokens(template.name);

    const subjectResult = renderTemplate({
      template: template.subject,
      data: mergedData,
      allowedTokens,
      escapeValues: false,
      stripTags: true, // Security: Strip HTML from subject lines
    });

    const htmlResult = renderTemplate({
      template: template.htmlBody,
      data: mergedData,
      allowedTokens,
      escapeValues: true,
    });

    const textResult = renderTemplate({
      template: template.textBody,
      data: mergedData,
      allowedTokens,
      escapeValues: false,
    });
    this.warnUnknownTokens(template.name, organizationId, [
      subjectResult,
      htmlResult,
      textResult,
    ]);
    this.warnMissingTokens(template.name, organizationId, [
      subjectResult,
      htmlResult,
      textResult,
    ]);

    // 5. Send Email with audit logging
    // Audit log is created OUTSIDE the transaction so it persists even if sending fails
    const [auditLog] = await this.db
      .insert(schema.emailAuditLogs)
      .values({
        templateName: template.name,
        recipientEmail: to,
        organizationId: organizationId || null,
        creatorId: creatorId || null,
        status: EMAIL_SEND_STATUS.PENDING,
        metadata: JSON.stringify(kept),
      })
      .returning();

    if (!auditLog) {
      throw new InternalServiceError('Failed to create audit log');
    }

    // The log row's id is this email's key: asked again, Resend sends it once.
    const { result, service } = await this.delivery.deliver(
      {
        to,
        toName,
        subject: subjectResult.content,
        html: emptyPicturesToWords(htmlResult.content),
        text: textResult.content,
      },
      {
        ...this.defaultFrom,
        name: letterhead.fromName ?? this.defaultFrom.name,
      },
      auditLog.id,
      { templateName, organizationId: organizationId || 'none' }
    );
    const isRefused = !result.success && !result.skipped;
    const reason = result.error || 'No reason given';

    // Outside a transaction, so what happened is kept whatever follows.
    await this.db
      .update(schema.emailAuditLogs)
      .set({
        status: isRefused
          ? EMAIL_SEND_STATUS.FAILED
          : EMAIL_SEND_STATUS.SUCCESS,
        service,
        messageId: result.messageId ?? null,
        ...(isRefused && { error: `${SEND_REFUSED}: ${reason}` }),
        updatedAt: new Date(),
      })
      .where(eq(schema.emailAuditLogs.id, auditLog.id));

    if (isRefused) {
      // The service's words go on the cause, not the message: a ServiceError's
      // message reaches the caller verbatim, and these name our configuration
      // ("API key is invalid") (Codex-adcgb).
      throw new InternalServiceError(SEND_REFUSED, undefined, {
        cause: new Error(reason),
      });
    }
    return result;
  }

  /**
   * Preview a rendered template without sending
   */
  async previewTemplate(
    templateName: string,
    data: TemplateData,
    organizationId?: string,
    creatorId?: string
  ) {
    const template = await this.templateRepository.findTemplate(
      templateName,
      organizationId,
      creatorId
    );

    if (!template) {
      throw new TemplateNotFoundError(templateName);
    }

    const { tokens } = await this.letterheads.of(template.name, organizationId);

    const mergedData = { ...tokens, ...data };
    const allowedTokens = getAllowedTokens(template.name);

    const subject = renderTemplate({
      template: template.subject,
      data: mergedData,
      allowedTokens,
      escapeValues: false,
    });
    const html = renderTemplate({
      template: template.htmlBody,
      data: mergedData,
      allowedTokens,
      escapeValues: true,
    });
    const text = renderTemplate({
      template: template.textBody,
      data: mergedData,
      allowedTokens,
      escapeValues: false,
    });
    this.warnUnknownTokens(template.name, organizationId, [
      subject,
      html,
      text,
    ]);

    return {
      subject: subject.content,
      html: emptyPicturesToWords(html.content),
      text: text.content,
    };
  }

  /**
   * A token the template uses but the template's allowlist does not name
   * renders as nothing. A stale or customised row then ships a blank: an
   * empty button link, "expires in  days". Warned once per render, with every
   * such token across the subject and both bodies.
   */
  private warnUnknownTokens(
    templateName: string,
    organizationId: string | null | undefined,
    results: ReadonlyArray<ReturnType<typeof renderTemplate>>
  ): void {
    const unknownTokens = [
      ...new Set(results.flatMap((result) => result.unknownTokens)),
    ];
    if (unknownTokens.length === 0) return;
    this.obs.warn(
      'Email template uses tokens it does not allow; they render as nothing',
      {
        templateName,
        organizationId: organizationId ?? null,
        unknownTokens,
      }
    );
  }

  /**
   * A token the template allows but the data lacks renders as nothing too:
   * a sender that stops passing a link while a row still points its button
   * at it. Warned once per send, with every such token, except those
   * whose copy reads well without them (`getTokensThatMayRenderBlank`). Not
   * on a preview: that renders an editor's sample data, where a gap is
   * expected and shows in the preview itself.
   */
  private warnMissingTokens(
    templateName: string,
    organizationId: string | null | undefined,
    results: ReadonlyArray<ReturnType<typeof renderTemplate>>
  ): void {
    const mayRenderBlank = getTokensThatMayRenderBlank(templateName);
    const missingTokens = [
      ...new Set(results.flatMap((result) => result.missingTokens)),
    ].filter((token) => !mayRenderBlank.includes(token));
    if (missingTokens.length === 0) return;
    this.obs.warn(
      'Email data lacks tokens its template uses; they render as nothing',
      {
        templateName,
        organizationId: organizationId ?? null,
        missingTokens,
      }
    );
  }
}
