import { deletedAccountEmail, EMAIL_SEND_STATUS } from '@codex/constants';
import { TEST_SEND_METADATA } from '@codex/database';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database, EmailProvider } from '../../types';
import { NotificationsService } from '../notifications-service';

// Shared mock for hasOptedOut — individual tests override the resolved value
const mockHasOptedOut = vi.fn().mockResolvedValue(false);

// Vitest 4 rejects arrow-function `mockImplementation` for `new`-able mocks.
// A class is the cleanest constructor-compatible mock here.
vi.mock('../notification-preferences-service', () => ({
  NotificationPreferencesService: class {
    hasOptedOut = mockHasOptedOut;
  },
}));

// Mock dependencies
const mockDbRaw = {
  query: {
    emailTemplates: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
  },
  insert: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
  returning: vi
    .fn()
    .mockResolvedValue([{ id: 'audit-log-1', status: 'pending' }]),
  update: vi.fn().mockReturnThis(),
  set: vi.fn().mockReturnThis(),
  where: vi.fn().mockResolvedValue([{ id: 'audit-log-1' }]),
  transaction: vi.fn().mockImplementation((cb) => cb(mockDb)),
};

const mockDb = mockDbRaw as unknown as Database;

const mockEmailProvider = {
  name: 'mock',
  send: vi.fn(),
} as unknown as EmailProvider;

describe('NotificationsService', () => {
  let service: NotificationsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new NotificationsService({
      db: mockDb,
      environment: 'test',
      emailProvider: mockEmailProvider,
    });
  });

  it('sends email successfully when template found', async () => {
    // Mock template
    (
      mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
    ).mockResolvedValue([
      {
        id: 'template-1',
        name: 'test-template',
        subject: 'Hello {{platformName}}',
        htmlBody: '<p>Welcome to {{platformName}}</p>',
        textBody: 'Welcome to {{platformName}}',
        scope: 'global',
      },
    ]);

    // Mock send result
    (mockEmailProvider.send as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
      messageId: 'msg-123',
    });

    const result = await service.sendEmail({
      to: 'user@example.com',
      templateName: 'test-template',
      data: { userName: 'Alice' },
    });

    expect(result.success).toBe(true);
    expect(mockDb.query.emailTemplates.findMany).toHaveBeenCalled();
    // Without org context, uses the platform's own name
    expect(mockEmailProvider.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'user@example.com',
        subject: 'Hello Revelations',
        html: expect.stringContaining('Welcome to Revelations'),
      }),
      expect.anything(),
      'audit-log-1'
    );
  });

  it('retries and then throws when the provider REPORTS failure without throwing', async () => {
    // ResendProvider catches every error and RETURNS { success: false, error }
    // — it never throws. sendWithRetry used to ignore that flag, so a failed
    // send was logged "Email sent successfully", never retried, and the
    // caller marked the emailAuditLogs row SUCCESS. Silent email loss.
    (
      mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
    ).mockResolvedValue([
      {
        id: 'template-1',
        name: 'test-template',
        subject: 'Hi',
        htmlBody: '<p>Hi</p>',
        textBody: 'Hi',
        scope: 'global',
      },
    ]);

    (mockEmailProvider.send as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: false,
      error: 'Resend rejected: domain not verified',
    });

    const thrown = await service
      .sendEmail({
        to: 'user@example.com',
        templateName: 'test-template',
        data: {},
      })
      .catch((error: unknown) => error);

    // DEFAULT_RETRY_CONFIG.maxRetries = 2, so 3 attempts total. The old code
    // called the provider exactly once and returned success.
    expect(mockEmailProvider.send).toHaveBeenCalledTimes(3);

    // The provider's words name its configuration, and a ServiceError's
    // message reaches the caller (the studio's test-send) verbatim, so they
    // ride on the cause: kept for the audit row, never sent (Codex-adcgb).
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toBe('Email provider reported failure');
    expect(((thrown as Error).cause as Error).message).toBe(
      'Resend rejected: domain not verified'
    );
    expect(mockDbRaw.set).toHaveBeenCalledWith(
      expect.objectContaining({
        status: EMAIL_SEND_STATUS.FAILED,
        error:
          'Email provider reported failure: Resend rejected: domain not verified',
      })
    );
  });

  // What somebody left running when they deleted their account still ends in
  // its own time, and the letter about that would only bounce.
  it("sends nothing to a deleted account's address", async () => {
    const result = await service.sendEmail({
      to: deletedAccountEmail('user-1'),
      templateName: 'test-template',
      data: {},
    });

    expect(result).toEqual({ success: false, skipped: 'account_deleted' });
    expect(mockEmailProvider.send).not.toHaveBeenCalled();
    expect(mockDb.query.emailTemplates.findMany).not.toHaveBeenCalled();
  });

  it('does NOT treat a user opt-out (success:false + skipped) as a provider failure', async () => {
    // The opt-out path returns { success: false, skipped: 'opted_out' }.
    // A naive `if (!result.success) throw` would convert a legitimate skip
    // into a retry storm and a FAILED audit row.
    (
      mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
    ).mockResolvedValue([
      {
        id: 'template-1',
        name: 'test-template',
        subject: 'Hi',
        htmlBody: '<p>Hi</p>',
        textBody: 'Hi',
        scope: 'global',
      },
    ]);

    (mockEmailProvider.send as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: false,
      skipped: 'opted_out',
    });

    const result = await service.sendEmail({
      to: 'user@example.com',
      templateName: 'test-template',
      data: {},
    });

    expect(result.skipped).toBe('opted_out');
    // One attempt only — a skip is terminal, not transient.
    expect(mockEmailProvider.send).toHaveBeenCalledTimes(1);
  });

  describe('which service sent it, in the log', () => {
    const cloudflare = { name: 'cloudflare', send: vi.fn() };
    const send = () =>
      new NotificationsService({
        db: mockDb,
        environment: 'test',
        emailProvider: mockEmailProvider,
        cloudflare: { provider: cloudflare, sendsTo: () => true },
      }).sendEmail({
        to: 'user@example.com',
        templateName: 'test-template',
        data: {},
      });

    beforeEach(() => {
      (
        mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
      ).mockResolvedValue([
        {
          id: 'template-1',
          name: 'test-template',
          subject: 'Hi',
          htmlBody: '<p>Hi</p>',
          textBody: 'Hi',
          scope: 'global',
        },
      ]);
    });

    it('keeps the service and its number for the email', async () => {
      cloudflare.send.mockResolvedValue({ success: true, messageId: '<c1@x>' });

      await send();

      expect(mockEmailProvider.send).not.toHaveBeenCalled();
      expect(mockDbRaw.set).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          status: EMAIL_SEND_STATUS.SUCCESS,
          service: 'cloudflare',
          messageId: '<c1@x>',
        })
      );
    });

    it('names the reserve when the reserve sent it', async () => {
      cloudflare.send.mockResolvedValue({
        success: false,
        error: 'E_DAILY_LIMIT_EXCEEDED: no',
        failure: { kind: 'service', code: 'E_DAILY_LIMIT_EXCEEDED' },
      });
      (mockEmailProvider.send as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: true,
        messageId: 'r1',
      });

      await expect(send()).resolves.toMatchObject({ success: true });

      expect(mockDbRaw.set).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          status: EMAIL_SEND_STATUS.SUCCESS,
          service: 'mock',
          messageId: 'r1',
        })
      );
    });

    it('says failed, and why, when the address cannot be reached', async () => {
      cloudflare.send.mockResolvedValue({
        success: false,
        error: 'E_RECIPIENT_SUPPRESSED: no',
        failure: { kind: 'address', code: 'E_RECIPIENT_SUPPRESSED' },
      });

      await expect(send()).rejects.toThrow('Email provider reported failure');

      expect(mockEmailProvider.send).not.toHaveBeenCalled();
      expect(mockDbRaw.set).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          status: EMAIL_SEND_STATUS.FAILED,
          service: 'cloudflare',
          error: 'Email provider reported failure: E_RECIPIENT_SUPPRESSED: no',
        })
      );
    });
  });

  it('throws error if template not found', async () => {
    (
      mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
    ).mockResolvedValue([]);

    // The error message is the base class message
    await expect(
      service.sendEmail({
        to: 'user@example.com',
        templateName: 'missing-template',
        data: {},
      })
    ).rejects.toThrow('Email template not found');
  });

  it('uses configured branding defaults when no organizationId provided', async () => {
    // Re-init service with custom config
    const customService = new NotificationsService({
      db: mockDb,
      environment: 'test',
      emailProvider: mockEmailProvider,
      defaults: {
        platformName: 'CustomPlatform',
        primaryColor: '#123456',
        supportEmail: 'custom@support.com',
      },
    });

    (
      mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
    ).mockResolvedValue([
      {
        name: 'test',
        subject: 'Welcome to {{platformName}}',
        htmlBody: '<p>Contact {{supportEmail}}</p>',
        textBody: 'Body',
        scope: 'global',
      },
    ]);
    (mockEmailProvider.send as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
    });

    await customService.sendEmail({
      to: 'test@example.com',
      templateName: 'test',
      data: {},
    });

    expect(mockEmailProvider.send).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: 'Welcome to CustomPlatform',
        html: expect.stringContaining('Contact custom@support.com'),
      }),
      expect.anything(),
      expect.any(String)
    );
  });

  // Verification tests for critical fixes

  it('strips HTML tags from subject line (XSS prevention)', async () => {
    (
      mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
    ).mockResolvedValue([
      {
        id: 't1',
        name: 'test',
        subject: 'Subject: {{platformName}}',
        htmlBody: 'Body',
        textBody: 'Body',
        scope: 'global',
      },
    ]);
    (mockEmailProvider.send as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
    });

    await expect(
      service.sendEmail({
        to: 'test@example.com',
        templateName: 'test',
        data: { platformName: '<script>bad</script>Safe' },
      })
    ).rejects.toThrow('HTML tags not allowed in subject lines');
  });

  it('uses findMany with OR conditions to resolve templates in single query (N+1 fix)', async () => {
    (
      mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
    ).mockResolvedValue([]);

    try {
      await service.sendEmail({
        to: 'test@example.com',
        templateName: 'test',
        data: {},
        organizationId: 'org-1',
        creatorId: 'creator-1',
      });
    } catch (_e) {
      // Expected template not found
    }

    const calls = (
      mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
    ).mock.calls;
    expect(calls.length).toBe(1); // Single query verification

    // Verify limit constraint
    expect(calls[0]![0].limit).toBe(3);
  });

  // ===========================================================================
  // Preference Checking
  // ===========================================================================

  describe('preference checking', () => {
    it('skips marketing email when user opted out', async () => {
      mockHasOptedOut.mockResolvedValue(true);

      const result = await service.sendEmail({
        to: 'user@example.com',
        templateName: 'promo-blast',
        data: {},
        category: 'marketing',
        userId: 'user-1',
      });

      expect(result.success).toBe(false);
      expect(result.skipped).toBe('opted_out');
      expect(mockEmailProvider.send).not.toHaveBeenCalled();
    });

    it('skips digest email when user opted out', async () => {
      mockHasOptedOut.mockResolvedValue(true);

      const result = await service.sendEmail({
        to: 'user@example.com',
        templateName: 'weekly-summary',
        data: {},
        category: 'digest',
        userId: 'user-1',
      });

      expect(result.success).toBe(false);
      expect(result.skipped).toBe('opted_out');
      expect(mockEmailProvider.send).not.toHaveBeenCalled();
    });

    it('always sends transactional email regardless of preferences', async () => {
      // Even if hasOptedOut would return true, transactional bypasses the check entirely
      mockHasOptedOut.mockResolvedValue(true);

      // Template mock needed since transactional emails proceed past preference check
      (
        mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
      ).mockResolvedValue([
        {
          id: 'template-1',
          name: 'order-receipt',
          subject: 'Your receipt',
          htmlBody: '<p>Thanks</p>',
          textBody: 'Thanks',
          scope: 'global',
        },
      ]);
      (mockEmailProvider.send as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: true,
        messageId: 'msg-456',
      });

      const result = await service.sendEmail({
        to: 'user@example.com',
        templateName: 'order-receipt',
        data: {},
        category: 'transactional',
        userId: 'user-1',
      });

      expect(result.success).toBe(true);
      expect(mockEmailProvider.send).toHaveBeenCalled();
      // hasOptedOut should never be called for transactional
      expect(mockHasOptedOut).not.toHaveBeenCalled();
    });

    it('sends email when no userId provided (skip preference check)', async () => {
      mockHasOptedOut.mockResolvedValue(true);

      // Template mock needed since emails proceed past preference check
      (
        mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
      ).mockResolvedValue([
        {
          id: 'template-1',
          name: 'promo-blast',
          subject: 'New content available',
          htmlBody: '<p>Check it out</p>',
          textBody: 'Check it out',
          scope: 'global',
        },
      ]);
      (mockEmailProvider.send as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: true,
        messageId: 'msg-789',
      });

      const result = await service.sendEmail({
        to: 'user@example.com',
        templateName: 'promo-blast',
        data: {},
        category: 'marketing',
        // no userId — cannot check preferences
      });

      expect(result.success).toBe(true);
      expect(mockEmailProvider.send).toHaveBeenCalled();
      // Preferences service should not be consulted without userId
      expect(mockHasOptedOut).not.toHaveBeenCalled();
    });

    it('sends email when no category provided (skip preference check)', async () => {
      mockHasOptedOut.mockResolvedValue(true);

      // Use a custom template name (not in templateDataSchemas) to avoid Zod validation
      (
        mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
      ).mockResolvedValue([
        {
          id: 'template-1',
          name: 'custom-notification',
          subject: 'Hello',
          htmlBody: '<p>Hello</p>',
          textBody: 'Hello',
          scope: 'global',
        },
      ]);
      (mockEmailProvider.send as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: true,
        messageId: 'msg-101',
      });

      const result = await service.sendEmail({
        to: 'user@example.com',
        templateName: 'custom-notification',
        data: {},
        userId: 'user-1',
        // no category — cannot check preferences
      });

      expect(result.success).toBe(true);
      expect(mockEmailProvider.send).toHaveBeenCalled();
      // Preferences service should not be consulted without category
      expect(mockHasOptedOut).not.toHaveBeenCalled();
    });

    it('writes audit log with skipped status when preference blocks send', async () => {
      mockHasOptedOut.mockResolvedValue(true);

      await service.sendEmail({
        to: 'user@example.com',
        templateName: 'newsletter',
        data: { foo: 'bar' },
        category: 'marketing',
        userId: 'user-1',
        organizationId: 'org-1',
        creatorId: 'creator-1',
      });

      // Verify audit log was written via db.insert().values()
      expect(mockDb.insert).toHaveBeenCalled();
      expect(mockDbRaw.values).toHaveBeenCalledWith(
        expect.objectContaining({
          templateName: 'newsletter',
          recipientEmail: 'user@example.com',
          organizationId: 'org-1',
          creatorId: 'creator-1',
          status: EMAIL_SEND_STATUS.SKIPPED,
          metadata: expect.stringContaining('"skipReason":"opted_out"'),
        })
      );

      // Verify metadata contains category and preserves original data
      const valuesCall = mockDbRaw.values.mock.calls[0]![0];
      const parsedMetadata = JSON.parse(valuesCall.metadata);
      expect(parsedMetadata.skipReason).toBe('opted_out');
      expect(parsedMetadata.category).toBe('marketing');
      expect(parsedMetadata.foo).toBe('bar');
    });
  });

  // Final review (scoping-security): the test-send route lets a creator or a
  // team member send any template, with any data, to anyone. The sweeps find
  // their own sends by keys in the email log's metadata, so a test send's
  // data must never reach it: the log keeps only a marker.
  describe('a link that lets its holder in, and the email log', () => {
    const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.token-of-one-reader';
    const at = (path: string) =>
      `https://marrow.revelations.studio${path}?token=${TOKEN}&back=%2Flibrary`;

    it.each([
      ['email-verification', 'verificationUrl', '/verify-email'],
      ['password-reset', 'resetUrl', '/reset-password'],
    ])('%s: the letter has it, the log does not', async (name, key, path) => {
      (
        mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
      ).mockResolvedValue([
        {
          id: `template-${name}`,
          name,
          subject: 'Hi',
          htmlBody: `<a href="{{${key}}}">Go</a>`,
          textBody: `{{${key}}}`,
          scope: 'global',
        },
      ]);
      (mockEmailProvider.send as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: true,
      });

      await service.sendEmail({
        to: 'user@example.com',
        templateName: name,
        data: { userName: 'Riley', expiryHours: '1', [key]: at(path) },
      });

      expect(
        (mockEmailProvider.send as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
      ).toMatchObject({ text: at(path) });
      expect(JSON.parse(mockDbRaw.values.mock.calls[0]![0].metadata)).toEqual({
        userName: 'Riley',
        expiryHours: '1',
      });
      expect(JSON.stringify(mockDbRaw.set.mock.calls)).not.toContain(TOKEN);
    });
  });

  describe('a test send and the email log', () => {
    const fields = {
      recipientName: 'Riley Stone',
      orgName: 'Acme Studios',
      otherPartyName: 'Sam Patel',
      revenueTypeLabel: 'subscription',
      sharePercentDisplay: '30%',
      termMonthsDisplay: '6 months',
      expiryDate: '2026-12-01',
      deepLinkUrl: 'https://acme.revelations.studio/studio',
    };
    // Every key a sweep reads from the log.
    const bookkeeping = {
      agreementId: 'agr-1',
      side: 'owner',
      feeNoticeId: 'fee-notice-1',
      feeNoticeRound: '2',
      priceMoveId: 'price-move-1',
    };

    beforeEach(() => {
      (
        mockDb.query.emailTemplates.findMany as ReturnType<typeof vi.fn>
      ).mockResolvedValue([
        {
          id: 'template-agr',
          name: 'agreement-expiring-soon',
          subject: 'Expiring soon: {{orgName}}',
          htmlBody: '<p>Hi {{recipientName}}, open {{deepLinkUrl}}</p>',
          textBody: 'Hi {{recipientName}}',
          scope: 'creator',
        },
      ]);
      (mockEmailProvider.send as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: true,
        messageId: 'msg-test-send',
      });
    });

    const send = (testSend?: boolean) =>
      service.sendEmail({
        to: 'owner@example.com',
        templateName: 'agreement-expiring-soon',
        data: { ...fields, ...bookkeeping },
        testSend,
      });
    const logged = () =>
      JSON.parse(mockDbRaw.values.mock.calls[0]![0].metadata);

    it("logs only that it was a test send, and still renders the caller's data", async () => {
      await send(true);

      expect(logged()).toEqual({ testSend: true });
      // The exact text the readers' `notATestSend` looks for.
      expect(mockDbRaw.values.mock.calls[0]![0].metadata).toBe(
        JSON.stringify(TEST_SEND_METADATA)
      );
      expect(mockEmailProvider.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'owner@example.com',
          subject: 'Expiring soon: Acme Studios',
          html: expect.stringContaining(
            'Hi Riley Stone, open https://acme.revelations.studio/studio'
          ),
        }),
        expect.anything(),
        expect.any(String)
      );
    });

    it('a real send keeps its data, the bookkeeping keys with it', async () => {
      await send();

      expect(logged()).toEqual({ ...fields, ...bookkeeping });
    });
  });
});
