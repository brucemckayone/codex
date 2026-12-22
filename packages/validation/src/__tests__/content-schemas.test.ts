import { CONTENT_ATTENTION_KINDS, CONTENT_LIFECYCLES } from '@codex/constants';
import { describe, expect, it } from 'vitest';
import {
  addContentCategoriesSchema,
  contentAccessGroupSchema,
  contentAttentionQuerySchema,
  contentBrowseQuerySchema,
  contentBulkAccessSchema,
  contentBulkCategoriesSchema,
  contentBulkSchema,
  contentQuerySchema,
  contentStatusEnum,
  contentTypeEnum,
  createContentSchema,
  createMediaItemSchema,
  createOrganizationSchema,
  mediaQuerySchema,
  mediaStatusEnum,
  mediaTypeEnum,
  publicContentArgsSchema,
  publicContentQuerySchema,
  topicSlugSchema,
  updateContentSchema,
  updateMediaItemSchema,
  updateOrganizationSchema,
  uploadRequestSchema,
  visibilityEnum,
} from '../content/content-schemas';

/**
 * Content Validation Schema Tests
 *
 * Test Strategy:
 * 1. Valid inputs (happy path)
 * 2. Invalid inputs (error cases)
 * 3. Edge cases (boundary conditions)
 * 4. Security validations (XSS, injection, path traversal)
 * 5. Database constraint alignment
 *
 * No database required - pure validation logic testing
 */

describe('Organization Schemas', () => {
  describe('createOrganizationSchema', () => {
    it('should validate correct organization data', () => {
      const validOrg = {
        name: 'Acme Corporation',
        slug: 'acme-corp',
        description: 'A leading provider of innovative solutions',
        logoUrl: 'https://example.com/logo.png',
        websiteUrl: 'https://acme.com',
      };

      const result = createOrganizationSchema.parse(validOrg);
      expect(result).toEqual(validOrg);
    });

    it('should validate minimal organization data', () => {
      const minimalOrg = {
        name: 'A',
        slug: 'a',
      };

      const result = createOrganizationSchema.parse(minimalOrg);
      expect(result.name).toBe('A');
      expect(result.slug).toBe('a');
    });

    it('should reject empty name', () => {
      expect(() =>
        createOrganizationSchema.parse({
          name: '',
          slug: 'test',
        })
      ).toThrow('Organization name must be at least 1 characters');
    });

    it('should reject name exceeding 255 characters', () => {
      expect(() =>
        createOrganizationSchema.parse({
          name: 'a'.repeat(256),
          slug: 'test',
        })
      ).toThrow('Organization name must be 255 characters or less');
    });

    it('should reject invalid slug format', () => {
      const invalidSlugs = [
        'spaces in slug',
        'special@chars',
        'special_chars',
        '-leading-hyphen',
        'trailing-hyphen-',
        'double--hyphen',
        '',
      ];

      invalidSlugs.forEach((slug) => {
        expect(() =>
          createOrganizationSchema.parse({
            name: 'Test',
            slug,
          })
        ).toThrow();
      });
    });

    it('should transform slug to lowercase', () => {
      const result = createOrganizationSchema.parse({
        name: 'Test',
        slug: 'TEST-SLUG',
      });

      expect(result.slug).toBe('test-slug');
    });

    it('should reject non-HTTP(S) URLs', () => {
      expect(() =>
        createOrganizationSchema.parse({
          name: 'Test',
          slug: 'test',
          logoUrl: 'javascript:alert(1)',
        })
      ).toThrow('URL must use HTTP or HTTPS protocol');

      expect(() =>
        createOrganizationSchema.parse({
          name: 'Test',
          slug: 'test',
          websiteUrl: 'data:text/html,<script>alert(1)</script>',
        })
      ).toThrow('URL must use HTTP or HTTPS protocol');
    });
  });

  describe('updateOrganizationSchema', () => {
    it('should allow partial updates', () => {
      const partialUpdate = {
        name: 'Updated Name',
      };

      const result = updateOrganizationSchema.parse(partialUpdate);
      expect(result.name).toBe('Updated Name');
      expect(result.slug).toBeUndefined();
    });

    it('should allow empty object', () => {
      const result = updateOrganizationSchema.parse({});
      expect(result).toEqual({});
    });
  });
});

describe('Media Item Schemas', () => {
  describe('createMediaItemSchema', () => {
    it('should validate correct video media data', () => {
      const validMedia = {
        title: 'My Awesome Video',
        description: 'A great video about coding',
        mediaType: 'video' as const,
        mimeType: 'video/mp4' as const,
        fileSizeBytes: 10485760, // 10MB
        r2Key: 'originals/abc123/video.mp4',
      };

      const result = createMediaItemSchema.parse(validMedia);
      expect(result).toEqual(validMedia);
    });

    it('should validate correct audio media data', () => {
      const validMedia = {
        title: 'Podcast Episode 1',
        mediaType: 'audio' as const,
        mimeType: 'audio/mpeg' as const,
        fileSizeBytes: 5242880, // 5MB
        r2Key: 'originals/def456/audio.mp3',
      };

      const result = createMediaItemSchema.parse(validMedia);
      expect(result.title).toBe('Podcast Episode 1');
    });

    it('should reject unsupported MIME types', () => {
      expect(() =>
        createMediaItemSchema.parse({
          title: 'Test',
          mediaType: 'video',
          mimeType: 'video/x-flv', // Not in whitelist
          fileSizeBytes: 1000,
          r2Key: 'test.flv',
        })
      ).toThrow('Invalid option'); // Zod v4 default message for enum validation
    });

    it('should reject file size exceeding 5GB', () => {
      expect(() =>
        createMediaItemSchema.parse({
          title: 'Test',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 6 * 1024 * 1024 * 1024, // 6GB
          r2Key: 'test.mp4',
        })
      ).toThrow('File size cannot exceed 5GB');
    });

    it('should reject zero file size', () => {
      expect(() =>
        createMediaItemSchema.parse({
          title: 'Test',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 0,
          r2Key: 'test.mp4',
        })
      ).toThrow('File size must be greater than 0');
    });

    it('should reject invalid R2 key characters', () => {
      const invalidKeys = [
        '../../../etc/passwd', // Path traversal
        'test file.mp4', // Spaces
        'test@file.mp4', // Special chars
        'test|file.mp4',
      ];

      invalidKeys.forEach((r2Key) => {
        expect(() =>
          createMediaItemSchema.parse({
            title: 'Test',
            mediaType: 'video',
            mimeType: 'video/mp4',
            fileSizeBytes: 1000,
            r2Key,
          })
        ).toThrow('R2 key contains invalid characters');
      });
    });
  });

  describe('updateMediaItemSchema', () => {
    it('allows the 5,000-character description create allows (Codex-a6ofh.1.4)', () => {
      expect(
        updateMediaItemSchema.safeParse({ description: 'd'.repeat(5000) })
          .success
      ).toBe(true);
      expect(
        updateMediaItemSchema.safeParse({ description: 'd'.repeat(5001) })
          .success
      ).toBe(false);
    });

    it('accepts what a creator may edit', () => {
      const result = updateMediaItemSchema.parse({
        title: 'Retitled',
        description: null,
      });
      expect(result).toEqual({ title: 'Retitled', description: null });
    });

    // A creator setting these skipped the transcode (`status: 'ready'`) or
    // pointed their item at someone else's stream (Codex-l2c48.9).
    it.each([
      { status: 'ready' },
      { hlsMasterPlaylistKey: 'other-creator/hls/master.m3u8' },
      { thumbnailKey: 'other-creator/thumb.webp' },
      { durationSeconds: 3600 },
      { width: 1920, height: 1080 },
    ])('refuses %o', (field) => {
      expect(
        updateMediaItemSchema.safeParse({ title: 'T', ...field }).success
      ).toBe(false);
    });
  });
});

describe('Content Schemas', () => {
  describe('createContentSchema', () => {
    it('should validate video content with all fields', () => {
      const validContent = {
        title: 'Introduction to TypeScript',
        slug: 'intro-to-typescript',
        description: 'Learn TypeScript from scratch',
        contentType: 'video' as const,
        mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
        organizationId: '123e4567-e89b-12d3-a456-426614174001',
        category: 'Programming',
        tags: ['typescript', 'javascript', 'tutorial'],
        thumbnailUrl: 'https://example.com/thumb.jpg',
        isPurchasable: true,
        priceCents: 999,
      };

      const result = createContentSchema.parse(validContent);
      expect(result).toEqual(validContent);
    });

    it('should validate minimal video content', () => {
      const minimalContent = {
        title: 'Test Video',
        slug: 'test-video',
        contentType: 'video' as const,
        mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
      };

      const result = createContentSchema.parse(minimalContent);
      // The schema no longer owns the access-mode default — the gate flags
      // stay unset on minimal input (ContentService.create applies isFree=true).
      expect(result.isFree).toBeUndefined();
      expect(result.isPurchasable).toBeUndefined();
      expect(result.tags).toEqual([]); // Default
    });

    it('should validate free content with free access type', () => {
      const freeContent = {
        title: 'Free Tutorial',
        slug: 'free-tutorial',
        contentType: 'video' as const,
        mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
        isFree: true,
        priceCents: null,
      };

      const result = createContentSchema.parse(freeContent);
      expect(result.priceCents).toBeNull();
      expect(result.isFree).toBe(true);
    });

    // A draft needs only a title and a type (Codex-a6ofh.2.1): its media,
    // body and price are checked when it publishes (@codex/content
    // assertPublishable), so each type saves bare.
    it.each([
      'video',
      'audio',
      'written',
    ] as const)('accepts a bare %s draft: a title and a type', (contentType) => {
      expect(() =>
        createContentSchema.parse({ title: 'Test', slug: 'test', contentType })
      ).not.toThrow();
    });

    it('should validate written content with contentBody', () => {
      const writtenContent = {
        title: 'My Blog Post',
        slug: 'my-blog-post',
        contentType: 'written' as const,
        contentBody: 'This is a long blog post about coding...',
        isFree: true,
        priceCents: null,
      };

      const result = createContentSchema.parse(writtenContent);
      expect(result.contentBody).toBeDefined();
    });

    it('accepts a purchasable draft with no price yet', () => {
      // Flag model (SPEC §6.1): priceCents pairs with isPurchasable, but a
      // draft may set the switch before the price. Publish refuses it until
      // the price is at least £1 (Codex-a6ofh.2.1).
      expect(() =>
        createContentSchema.parse({
          title: 'Test',
          slug: 'test',
          contentType: 'video',
          mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
          isPurchasable: true,
        })
      ).not.toThrow();
    });

    it('should reject price exceeding £100,000', () => {
      expect(() =>
        createContentSchema.parse({
          title: 'Test',
          slug: 'test',
          contentType: 'video',
          mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
          priceCents: 10000001,
        })
      ).toThrow('Maximum price is £100,000');
    });

    it('should reject negative price', () => {
      expect(() =>
        createContentSchema.parse({
          title: 'Test',
          slug: 'test',
          contentType: 'video',
          mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
          priceCents: -1,
        })
      ).toThrow('Price cannot be negative');
    });

    it('should reject more than 20 tags', () => {
      expect(() =>
        createContentSchema.parse({
          title: 'Test',
          slug: 'test',
          contentType: 'video',
          mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
          tags: Array(21).fill('tag'),
        })
      ).toThrow('Maximum 20 tags allowed');
    });

    it('should reject tags exceeding 50 characters', () => {
      expect(() =>
        createContentSchema.parse({
          title: 'Test',
          slug: 'test',
          contentType: 'video',
          mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
          tags: ['a'.repeat(51)],
        })
      ).toThrow('Tag must be 50 characters or less');
    });

    it('should reject empty tags', () => {
      expect(() =>
        createContentSchema.parse({
          title: 'Test',
          slug: 'test',
          contentType: 'video',
          mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
          tags: [''],
        })
      ).toThrow('Tag cannot be empty');
    });

    it('should trim whitespace from tags', () => {
      const result = createContentSchema.parse({
        title: 'Test',
        slug: 'test',
        contentType: 'video',
        mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
        tags: ['  typescript  ', '  javascript  '],
      });

      expect(result.tags).toEqual(['typescript', 'javascript']);
    });

    it('should reject invalid UUIDs', () => {
      expect(() =>
        createContentSchema.parse({
          title: 'Test',
          slug: 'test',
          contentType: 'video',
          mediaItemId: 'not-a-uuid',
        })
      ).toThrow('Invalid ID format');
    });
  });

  describe('updateContentSchema', () => {
    it('should allow partial updates', () => {
      const partialUpdate = {
        title: 'Updated Title',
        priceCents: 1499,
      };

      const result = updateContentSchema.parse(partialUpdate);
      expect(result.title).toBe('Updated Title');
      expect(result.priceCents).toBe(1499);
    });

    it('should not allow updating mediaItemId', () => {
      const update = updateContentSchema.parse({
        title: 'Test',
      });

      expect('mediaItemId' in update).toBe(false);
    });
  });

  describe('access-policy flag refinements (SPEC §6.1)', () => {
    // The former mutually-exclusive accessType/minimumTierId coupling was
    // hard-replaced by separable, non-exclusive flags. The write schema now
    // enforces two invariants (plus the org-scoping ones):
    //   - isPurchasable requires a positive priceCents
    //   - includedInTierId / isFollowerGated / isTeamOnly require an org
    const tierUuid = '123e4567-e89b-12d3-a456-426614174000';
    const orgUuid = '223e4567-e89b-12d3-a456-426614174000';
    const mediaUuid = '323e4567-e89b-12d3-a456-426614174000';

    const baseVideo = {
      title: 'T',
      slug: 'test',
      contentType: 'video' as const,
      mediaItemId: mediaUuid,
      organizationId: orgUuid,
    };

    const orglessVideo = {
      title: 'T',
      slug: 'test',
      contentType: 'video' as const,
      mediaItemId: mediaUuid,
    };

    it('accepts purchasable content with a positive price', () => {
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isPurchasable: true,
          priceCents: 1000,
        })
      ).not.toThrow();
    });

    it('accepts purchasable content that is also tier-included (hybrid)', () => {
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isPurchasable: true,
          priceCents: 1000,
          includedInTierId: tierUuid,
        })
      ).not.toThrow();
    });

    it('accepts tier-included content with an org', () => {
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          includedInTierId: tierUuid,
        })
      ).not.toThrow();
    });

    // Publish refuses both until the price is at least £1 (Codex-a6ofh.2.1).
    it.each([
      ['no price', undefined],
      ['a zero price', 0],
    ])('accepts a purchasable draft with %s', (_case, priceCents) => {
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isPurchasable: true,
          priceCents,
        })
      ).not.toThrow();
    });

    it('still refuses a price between 1p and 99p, even on a draft', () => {
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isPurchasable: true,
          priceCents: 50,
        })
      ).toThrow(/£1\.00/);
    });

    it('rejects follower-gated content without an org', () => {
      expect(() =>
        createContentSchema.parse({
          ...orglessVideo,
          isFollowerGated: true,
        })
      ).toThrow(/Followers-only content requires an organisation/i);
    });

    it('rejects team-only content without an org', () => {
      expect(() =>
        createContentSchema.parse({
          ...orglessVideo,
          isTeamOnly: true,
        })
      ).toThrow(/Team-only content requires an organisation/i);
    });

    it('allows a partial update carrying only a gate flag', () => {
      expect(() => updateContentSchema.parse({ isFree: true })).not.toThrow();
    });

    // Codex-a6ofh.2.1: a draft may be for sale before it has a price, as on
    // create. Publish refuses it, and so does a save of a LIVE piece
    // (ContentService.update), with PRICE_REQUIRED.
    it.each([
      ['a zero price', 0],
      ['no price', null],
    ])('accepts a partial update marking purchasable with %s', (_label, priceCents) => {
      expect(() =>
        updateContentSchema.parse({ isPurchasable: true, priceCents })
      ).not.toThrow();
    });

    // Codex-2hxff.32: Stripe refuses card charges under £0.30, so a sub-£1
    // price passed here and only failed when a buyer reached Checkout.
    it('rejects purchasable content priced under £1.00, on create and update', () => {
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isPurchasable: true,
          priceCents: 99,
        })
      ).toThrow('Minimum price is £1.00 (100 pence)');
      expect(() => updateContentSchema.parse({ priceCents: 29 })).toThrow(
        'Minimum price is £1.00 (100 pence)'
      );
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isPurchasable: true,
          priceCents: 100,
        })
      ).not.toThrow();
    });

    // ── Non-free content MUST declare a gate (subscribers-without-tier bypass) ──
    // Regression guard for the WP-1 hole this suite previously lacked: the studio
    // "subscribers" pick with no tier emitted isFree:false + every gate off,
    // which the resolver falls through to PUBLIC (a paywall bypass). The write
    // schema now rejects any explicitly non-free, zero-gate row on BOTH create
    // and update, and accepts every legitimately-gated combination.
    it('rejects non-free content with no access gate (subscribers without a tier)', () => {
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isFree: false,
          // no isPurchasable / includedInTierId / isFollowerGated / isTeamOnly / courseOnly
        })
      ).toThrow(/at least one access gate/i);
    });

    it('rejects an update marking content non-free with no access gate', () => {
      expect(() => updateContentSchema.parse({ isFree: false })).toThrow(
        /at least one access gate/i
      );
    });

    it('accepts non-free content gated by a tier (the subscribers fix)', () => {
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isFree: false,
          includedInTierId: tierUuid,
        })
      ).not.toThrow();
    });

    it('accepts non-free content gated by followers', () => {
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isFree: false,
          isFollowerGated: true,
        })
      ).not.toThrow();
    });

    it('accepts non-free content gated by team-only', () => {
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isFree: false,
          isTeamOnly: true,
        })
      ).not.toThrow();
    });

    it('accepts non-free content gated by a price (paid)', () => {
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isFree: false,
          isPurchasable: true,
          priceCents: 1000,
        })
      ).not.toThrow();
    });

    it('accepts free content (isFree true) with no gate', () => {
      expect(() =>
        createContentSchema.parse({ ...baseVideo, isFree: true })
      ).not.toThrow();
    });

    it('accepts an update setting a non-free row WITH a tier gate', () => {
      expect(() =>
        updateContentSchema.parse({
          isFree: false,
          includedInTierId: tierUuid,
          organizationId: orgUuid,
        })
      ).not.toThrow();
    });

    // ── A PRICE IS A GATE, in BOTH directions (Codex-al9ft) ──────────────
    // Every case above pairs `priceCents` with `isPurchasable`, so price-ALONE
    // was never exercised in either direction. It needed to be: `@codex/access`
    // gates on `(priceCents ?? 0) > 0` and never reads `isFree`/`isPurchasable`,
    // so a price alone IS the paywall. Two consequences the old schema got
    // wrong — it accepted the dangerous row and rejected the legitimate one:
    //   - priced + isFree:true  slipped through (every other refinement here is
    //     guarded by `if (isPurchasable)` or `if (isFree !== false)`), and
    //     apps/web then served its body to anonymous visitors; and
    //   - priced + isFree:false with no FLAG was rejected as "no access gate",
    //     even though the message has always named price as one.
    it('rejects priced content explicitly marked free (the al9ft leak)', () => {
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isFree: true,
          priceCents: 1999,
        })
      ).toThrow(/priced content cannot be free/i);
    });

    it('rejects an update marking priced content free', () => {
      expect(() =>
        updateContentSchema.parse({ isFree: true, priceCents: 1999 })
      ).toThrow(/priced content cannot be free/i);
    });

    it('accepts non-free content gated by a price ALONE (no isPurchasable)', () => {
      // The legitimate row the old zero-gate refinement wrongly rejected.
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isFree: false,
          priceCents: 1999,
        })
      ).not.toThrow();
    });

    it('treats a null or zero price as NOT a gate, so free stays valid', () => {
      // Mirrors @codex/access's `(priceCents ?? 0) > 0` — only a POSITIVE
      // price gates. A free row may carry priceCents null/0 unchanged.
      expect(() =>
        createContentSchema.parse({
          ...baseVideo,
          isFree: true,
          priceCents: null,
        })
      ).not.toThrow();
      expect(() =>
        updateContentSchema.parse({ isFree: true, priceCents: 0 })
      ).not.toThrow();
    });
  });

  describe('orgless content cannot be tier-gated (Codex-up7bx)', () => {
    // subscription_tiers is org-scoped; a tier on content with no
    // organizationId is a semantically invalid row the access layer must
    // fail closed on. The write schema rejects it outright.
    const tierUuid = '123e4567-e89b-12d3-a456-426614174000';
    const orgUuid = '223e4567-e89b-12d3-a456-426614174000';
    const mediaUuid = '323e4567-e89b-12d3-a456-426614174000';

    const orglessBase = {
      title: 'T',
      slug: 'orgless-test',
      contentType: 'video' as const,
      mediaItemId: mediaUuid,
    };

    it('rejects orgless tier-included content (hybrid mode needs an org)', () => {
      expect(() =>
        createContentSchema.parse({
          ...orglessBase,
          isPurchasable: true,
          priceCents: 1000,
          includedInTierId: tierUuid,
          // organizationId intentionally absent
        })
      ).toThrow(/orgless content cannot be tier-gated/i);
    });

    it('rejects orgless tier-included content with an explicitly-null org', () => {
      expect(() =>
        createContentSchema.parse({
          ...orglessBase,
          isPurchasable: true,
          priceCents: 1000,
          includedInTierId: tierUuid,
          organizationId: null,
        })
      ).toThrow(/orgless content cannot be tier-gated/i);
    });

    it('accepts org-scoped tier-included content (the legitimate counterpart)', () => {
      expect(() =>
        createContentSchema.parse({
          ...orglessBase,
          isPurchasable: true,
          priceCents: 1000,
          includedInTierId: tierUuid,
          organizationId: orgUuid,
        })
      ).not.toThrow();
    });

    it('accepts orgless content with NO tier (unchanged)', () => {
      expect(() =>
        createContentSchema.parse({
          ...orglessBase,
          isFree: true,
        })
      ).not.toThrow();
    });

    it('rejects a partial update that sets a tier while clearing the org', () => {
      expect(() =>
        updateContentSchema.parse({
          isPurchasable: true,
          priceCents: 1000,
          includedInTierId: tierUuid,
          organizationId: null,
        })
      ).toThrow(/orgless content cannot be tier-gated/i);
    });

    it('defers the tier-without-org case to the service when org is omitted from the update', () => {
      // organizationId absent → schema can't reason about the existing row;
      // ContentService.update() applies the defensive clamp.
      expect(() =>
        updateContentSchema.parse({
          isPurchasable: true,
          priceCents: 1000,
          includedInTierId: tierUuid,
        })
      ).not.toThrow();
    });
  });
});

describe('Query Schemas', () => {
  describe('contentQuerySchema', () => {
    it('should validate with default values', () => {
      const result = contentQuerySchema.parse({});

      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
      expect(result.sortBy).toBe('createdAt');
      expect(result.sortOrder).toBe('desc');
    });

    it('should validate with all filters', () => {
      const query = {
        page: 2,
        limit: 50,
        status: 'published' as const,
        contentType: 'video' as const,
        accessType: 'free' as const,
        category: 'Programming',
        organizationId: '123e4567-e89b-12d3-a456-426614174000',
        creatorId: 'GV762T8n0fCnqy3qxRvoMjJZ7hTTd44b',
        search: 'typescript tutorial',
        sortBy: 'publishedAt' as const,
        sortOrder: 'asc' as const,
      };

      const result = contentQuerySchema.parse(query);
      expect(result).toEqual(query);
    });

    // creatorId is a user id (BetterAuth text), not a uuid (Codex-osuqt).
    it('should validate with creatorId filter', () => {
      const query = {
        creatorId: 'GV762T8n0fCnqy3qxRvoMjJZ7hTTd44b',
      };

      const result = contentQuerySchema.parse(query);
      expect(result.creatorId).toBe('GV762T8n0fCnqy3qxRvoMjJZ7hTTd44b');
    });

    it('should reject invalid creatorId format', () => {
      expect(() =>
        contentQuerySchema.parse({ creatorId: 'x:feat:true' })
      ).toThrow('Invalid user ID format');
    });

    // The personal studio's "Where" (Codex-a6ofh.3.2). The one scope is
    // personal: "everywhere" is no scope, and an org is its organizationId.
    it('takes scope=personal, and nothing else', () => {
      expect(contentQuerySchema.parse({ scope: 'personal' }).scope).toBe(
        'personal'
      );
      expect(contentQuerySchema.parse({}).scope).toBeUndefined();
      for (const scope of ['all', 'org', '']) {
        expect(contentQuerySchema.safeParse({ scope }).success).toBe(false);
      }
    });

    it('refuses scope=personal beside an organizationId: two answers to where', () => {
      const result = contentQuerySchema.safeParse({
        scope: 'personal',
        organizationId: '3c111111-1111-4111-8111-111111111999',
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(['scope']);
    });

    // The org studio's Category facet (Codex-a6ofh.3.3).
    it('takes one categoryId, a uuid, and refuses a slug in it', () => {
      const id = '7c000000-0000-4000-8000-000000000001';
      expect(contentQuerySchema.parse({ categoryId: id }).categoryId).toBe(id);
      expect(
        contentQuerySchema.safeParse({ categoryId: 'tutorials' }).success
      ).toBe(false);
    });

    it('takes include=categories (the rows named) and nothing else there', () => {
      expect(contentQuerySchema.parse({ include: 'categories' }).include).toBe(
        'categories'
      );
      expect(contentQuerySchema.safeParse({ include: 'body' }).success).toBe(
        false
      );
    });

    it('browse refuses any scope: it means nothing across creators', () => {
      const result = contentBrowseQuerySchema.safeParse({
        scope: 'personal',
        organizationId: '3c111111-1111-4111-8111-111111111999',
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(['scope']);
      // Still a browse: the org is required, the rest of the fields kept.
      expect(
        contentBrowseQuerySchema.safeParse({
          organizationId: '3c111111-1111-4111-8111-111111111999',
          sortBy: 'title',
        }).success
      ).toBe(true);
      expect(contentBrowseQuerySchema.safeParse({}).success).toBe(false);
    });

    it('takes each "Needs you" kind as needs, and nothing else (Codex-a6ofh.3.4)', () => {
      for (const kind of CONTENT_ATTENTION_KINDS) {
        expect(contentQuerySchema.parse({ needs: kind }).needs).toBe(kind);
      }
      expect(contentQuerySchema.safeParse({ needs: 'urgent' }).success).toBe(
        false
      );
    });

    it('browse refuses needs: a creator’s own pieces mean nothing across creators', () => {
      const result = contentBrowseQuerySchema.safeParse({
        needs: 'ready',
        organizationId: '3c111111-1111-4111-8111-111111111999',
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(['needs']);
    });

    it('takes each lifecycle, and nothing else (Codex-a6ofh.3.6)', () => {
      for (const lifecycle of CONTENT_LIFECYCLES) {
        expect(contentQuerySchema.parse({ lifecycle }).lifecycle).toBe(
          lifecycle
        );
      }
      // The stored status's word is not a lifecycle.
      expect(
        contentQuerySchema.safeParse({ lifecycle: 'archived' }).success
      ).toBe(false);
    });

    it('refuses a lifecycle beside a status: two answers to which', () => {
      const result = contentQuerySchema.safeParse({
        lifecycle: 'off-sale',
        status: 'draft',
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(['lifecycle']);
      expect(contentQuerySchema.safeParse({ status: 'draft' }).success).toBe(
        true
      );
    });

    it('browse refuses a lifecycle: it lists what is on sale', () => {
      const result = contentBrowseQuerySchema.safeParse({
        lifecycle: 'off-sale',
        organizationId: '3c111111-1111-4111-8111-111111111999',
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(['lifecycle']);
    });

    it('should reject page less than 1', () => {
      expect(() => contentQuerySchema.parse({ page: 0 })).toThrow();
    });

    it('should reject limit exceeding 100', () => {
      expect(() => contentQuerySchema.parse({ limit: 101 })).toThrow();
    });

    it('should reject invalid sortBy field', () => {
      expect(() =>
        contentQuerySchema.parse({ sortBy: 'invalidField' })
      ).toThrow();
    });
  });

  describe('contentAttentionQuerySchema (Codex-a6ofh.3.4)', () => {
    const ORG = '3c111111-1111-4111-8111-111111111999';

    it('looks where the list looks: one org, personal, or everywhere', () => {
      expect(
        contentAttentionQuerySchema.parse({ organizationId: ORG })
      ).toEqual({ organizationId: ORG });
      expect(contentAttentionQuerySchema.parse({ scope: 'personal' })).toEqual({
        scope: 'personal',
      });
      expect(contentAttentionQuerySchema.parse({})).toEqual({});
    });

    it('refuses scope=personal beside an organizationId, as the list does', () => {
      const result = contentAttentionQuerySchema.safeParse({
        scope: 'personal',
        organizationId: ORG,
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(['scope']);
    });

    it('drops the list’s other filters: the counts are a to-do, not a view', () => {
      expect(
        contentAttentionQuerySchema.parse({ organizationId: ORG, search: 'x' })
      ).toEqual({ organizationId: ORG });
      expect(
        contentAttentionQuerySchema.safeParse({ organizationId: 'not-a-uuid' })
          .success
      ).toBe(false);
    });
  });

  describe('mediaQuerySchema', () => {
    it('should validate with defaults', () => {
      const result = mediaQuerySchema.parse({});

      expect(result.page).toBe(1);
      // 24 divides into the library's 4, 3 and 2 columns (Codex-a6ofh.1.4).
      expect(result.limit).toBe(24);
      expect(result.sortBy).toBe('createdAt');
      expect(result.usage).toBe('any');
      expect(result.search).toBeUndefined();
    });

    it('takes a status group as well as a raw status, and nothing else', () => {
      for (const status of [
        'processing',
        'attention',
        'attachable',
        'uploading',
        'failed',
      ]) {
        expect(mediaQuerySchema.parse({ status }).status).toBe(status);
      }
      expect(mediaQuerySchema.safeParse({ status: 'stalled' }).success).toBe(
        false
      );
    });

    it('takes the usage filter, the two new sorts, and bounds the search', () => {
      const result = mediaQuerySchema.parse({
        usage: 'unused',
        sortBy: 'fileSizeBytes',
        search: '  50% off  ',
      });
      expect(result).toMatchObject({
        usage: 'unused',
        sortBy: 'fileSizeBytes',
        search: '50% off',
      });
      expect(mediaQuerySchema.parse({ sortBy: 'durationSeconds' }).sortBy).toBe(
        'durationSeconds'
      );
      expect(mediaQuerySchema.safeParse({ usage: 'some' }).success).toBe(false);
      expect(
        mediaQuerySchema.safeParse({ search: 'x'.repeat(256) }).success
      ).toBe(false);
    });

    it('should validate with filters', () => {
      const query = {
        status: 'ready' as const,
        mediaType: 'video' as const,
        sortBy: 'uploadedAt' as const,
      };

      const result = mediaQuerySchema.parse(query);
      expect(result.status).toBe('ready');
      expect(result.mediaType).toBe('video');
    });
  });
});

describe('Upload Request Schema', () => {
  describe('uploadRequestSchema', () => {
    it('should validate correct upload request', () => {
      const validRequest = {
        filename: 'video.mp4',
        contentType: 'video/mp4' as const,
        fileSizeBytes: 10485760,
        title: 'My Video',
        description: 'A great video',
        mediaType: 'video' as const,
      };

      const result = uploadRequestSchema.parse(validRequest);
      expect(result).toEqual(validRequest);
    });

    it('should reject filename with path traversal', () => {
      expect(() =>
        uploadRequestSchema.parse({
          filename: '../../../etc/passwd',
          contentType: 'video/mp4',
          fileSizeBytes: 1000,
          title: 'Test',
          mediaType: 'video',
        })
      ).toThrow('Filename contains invalid characters');
    });

    it('should reject filename with spaces', () => {
      expect(() =>
        uploadRequestSchema.parse({
          filename: 'my video.mp4',
          contentType: 'video/mp4',
          fileSizeBytes: 1000,
          title: 'Test',
          mediaType: 'video',
        })
      ).toThrow('Filename contains invalid characters');
    });

    it('should allow valid filename characters', () => {
      const validFilenames = [
        'video.mp4',
        'video-final.mp4',
        'video_v2.mp4',
        'video.final.mp4',
      ];

      validFilenames.forEach((filename) => {
        const result = uploadRequestSchema.parse({
          filename,
          contentType: 'video/mp4',
          fileSizeBytes: 1000,
          title: 'Test',
          mediaType: 'video',
        });

        expect(result.filename).toBe(filename);
      });
    });
  });
});

describe('Enum Schemas', () => {
  it('should validate mediaTypeEnum', () => {
    expect(mediaTypeEnum.parse('video')).toBe('video');
    expect(mediaTypeEnum.parse('audio')).toBe('audio');
    expect(() => mediaTypeEnum.parse('invalid')).toThrow('Invalid option');
  });

  it('should validate mediaStatusEnum', () => {
    const validStatuses = [
      'uploading',
      'uploaded',
      'transcoding',
      'ready',
      'failed',
    ];
    validStatuses.forEach((status) => {
      expect(mediaStatusEnum.parse(status)).toBe(status);
    });
    expect(() => mediaStatusEnum.parse('invalid')).toThrow('Invalid option');
  });

  it('should validate contentTypeEnum', () => {
    expect(contentTypeEnum.parse('video')).toBe('video');
    expect(contentTypeEnum.parse('audio')).toBe('audio');
    expect(contentTypeEnum.parse('written')).toBe('written');
    expect(() => contentTypeEnum.parse('invalid')).toThrow('Invalid option');
  });

  it('should validate visibilityEnum', () => {
    const validVisibilities = [
      'public',
      'private',
      'members_only',
      'purchased_only',
    ];
    validVisibilities.forEach((visibility) => {
      expect(visibilityEnum.parse(visibility)).toBe(visibility);
    });
    expect(() => visibilityEnum.parse('invalid')).toThrow('Invalid option');
  });

  it('should validate contentStatusEnum', () => {
    expect(contentStatusEnum.parse('draft')).toBe('draft');
    expect(contentStatusEnum.parse('published')).toBe('published');
    expect(contentStatusEnum.parse('archived')).toBe('archived');
    expect(() => contentStatusEnum.parse('invalid')).toThrow('Invalid option');
  });
});

describe('Security Validations', () => {
  describe('XSS Prevention', () => {
    it('should reject javascript: URLs', () => {
      expect(() =>
        createOrganizationSchema.parse({
          name: 'Test',
          slug: 'test',
          logoUrl: 'javascript:alert(1)',
        })
      ).toThrow();

      expect(() =>
        createContentSchema.parse({
          title: 'Test',
          slug: 'test',
          contentType: 'video',
          mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
          thumbnailUrl: 'javascript:alert(1)',
        })
      ).toThrow();
    });

    it('should reject data: URLs', () => {
      expect(() =>
        createOrganizationSchema.parse({
          name: 'Test',
          slug: 'test',
          websiteUrl: 'data:text/html,<script>alert(1)</script>',
        })
      ).toThrow();
    });
  });

  describe('Path Traversal Prevention', () => {
    it('should reject path traversal in R2 keys', () => {
      expect(() =>
        createMediaItemSchema.parse({
          title: 'Test',
          mediaType: 'video',
          mimeType: 'video/mp4',
          fileSizeBytes: 1000,
          r2Key: '../../../etc/passwd',
        })
      ).toThrow();
    });

    it('should reject path traversal in filenames', () => {
      expect(() =>
        uploadRequestSchema.parse({
          filename: '../../../etc/passwd',
          contentType: 'video/mp4',
          fileSizeBytes: 1000,
          title: 'Test',
          mediaType: 'video',
        })
      ).toThrow();
    });
  });

  describe('Database Constraint Alignment', () => {
    it('should enforce CHECK constraint on media_type', () => {
      // Only 'video' and 'audio' allowed (matches line 73 in database schema)
      expect(() =>
        createMediaItemSchema.parse({
          title: 'Test',
          mediaType: 'document', // Not in enum
          mimeType: 'video/mp4',
          fileSizeBytes: 1000,
          r2Key: 'test.mp4',
        })
      ).toThrow();
    });

    it('should enforce CHECK constraint on media_status', () => {
      // Only specific statuses allowed (matches line 72 in database schema)
      expect(() =>
        updateMediaItemSchema.parse({
          status: 'processing', // Not in enum
        })
      ).toThrow();
    });

    it('should enforce CHECK constraint on content_type', () => {
      // Only 'video', 'audio', 'written' allowed (matches line 150 in database schema)
      expect(() =>
        createContentSchema.parse({
          title: 'Test',
          slug: 'test',
          contentType: 'image', // Not in enum
          mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
        })
      ).toThrow();
    });

    it('should reject a non-boolean access-policy flag', () => {
      // The flag policy columns are booleans (SPEC §6.1) — a non-boolean value
      // is rejected by the schema (replaces the former accessType enum CHECK).
      expect(() =>
        createContentSchema.parse({
          title: 'Test',
          slug: 'test',
          contentType: 'video',
          mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
          isPurchasable: 'hidden', // Not a boolean
        })
      ).toThrow();
    });

    it('should enforce CHECK constraint on price_cents non-negative', () => {
      // Price must be >= 0 (matches line 151 in database schema)
      expect(() =>
        createContentSchema.parse({
          title: 'Test',
          slug: 'test',
          contentType: 'video',
          mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
          priceCents: -100,
        })
      ).toThrow();
    });
  });
});

/**
 * Codex-moyu5 — a PATCH that omits `tags` must not wipe the tag array.
 *
 * `tagsSchema` ends `.optional().default([])`, which is correct for a create:
 * an absent value legitimately means "no tags". `updateContentSchema` is
 * `baseContentSchema.partial()`, and `.partial()` makes a key optional WITHOUT
 * removing an inner default — a `ZodOptional<ZodDefault<…>>` still fills the
 * key in. So an update payload that never mentioned tags parsed to
 * `tags: []`, indistinguishable from a deliberate clear, and
 * `ContentService.update()` spreads the validated partial straight into
 * `.set()`.
 *
 * These cases live at the schema layer deliberately: that is where the defect
 * is, and it is the only layer that can be verified without the database
 * (Codex-bsbf8). `tags` was the only field in `baseContentSchema` carrying a
 * default, so the blast radius is exactly this one field.
 */
describe('Codex-moyu5: updateContentSchema tag preservation', () => {
  describe('an omitted key must stay omitted', () => {
    it('does NOT materialise tags when the payload omits them', () => {
      const parsed = updateContentSchema.parse({ title: 'Updated title' });

      // The KEY must be absent, not merely empty: `update()` spreads the
      // parsed object into `.set()`, so a present key is a written column.
      expect('tags' in parsed).toBe(false);
      expect(parsed.tags).toBeUndefined();
    });

    it('omits tags for an empty patch too', () => {
      expect('tags' in updateContentSchema.parse({})).toBe(false);
    });
  });

  describe('explicit values still round-trip', () => {
    it('keeps an explicit tag array', () => {
      const parsed = updateContentSchema.parse({ tags: ['alpha', 'beta'] });
      expect(parsed.tags).toEqual(['alpha', 'beta']);
    });

    it('an explicit empty array still CLEARS — that is a real intent', () => {
      const parsed = updateContentSchema.parse({ tags: [] });

      // The distinction this fix restores: `[]` present means clear, absent
      // means leave alone. Before the fix both produced `tags: []`.
      expect('tags' in parsed).toBe(true);
      expect(parsed.tags).toEqual([]);
    });

    it('still enforces the tag constraints it validated before', () => {
      expect(() =>
        updateContentSchema.parse({ tags: Array(21).fill('x') })
      ).toThrow();
      expect(() => updateContentSchema.parse({ tags: [''] })).toThrow();
      expect(() =>
        updateContentSchema.parse({ tags: ['x'.repeat(51)] })
      ).toThrow();
    });
  });

  describe('create keeps its default — the fix is update-only', () => {
    it('createContentSchema still defaults tags to an empty array', () => {
      const parsed = createContentSchema.parse({
        title: 'A written post',
        slug: 'a-written-post',
        contentType: 'written' as const,
        contentBody: 'Body copy for the post, long enough to be valid.',
        isFree: true,
        priceCents: null,
      });

      // On a create, "no tags given" genuinely means "no tags", and the
      // column is NOT NULL-friendly only because of this default. Removing it
      // here as well would have been the wrong fix.
      expect(parsed.tags).toEqual([]);
    });
  });

  describe('CALIBRATION', () => {
    it('the assertion can tell a present key from an absent one', () => {
      // `toBeUndefined()` alone passes for both `{}` and `{ tags: undefined }`,
      // and only one of those survives a spread into `.set()`. This confirms
      // the `in` check is what discriminates.
      expect('tags' in { tags: undefined }).toBe(true);
      expect('tags' in ({} as { tags?: string[] })).toBe(false);
    });
  });
});

// A creator's public profile lists their published content across every org
// they publish in, by creatorId alone (Codex-osuqt). The scope rule still
// refuses a query with no scope at all: that is platform-wide enumeration,
// which only /discover does, on purpose.
describe('Codex-osuqt: publicContentQuerySchema scopes', () => {
  const uuid = '5f0c1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b';
  const userId = 'GV762T8n0fCnqy3qxRvoMjJZ7hTTd44b';

  it.each([
    ['orgId', { orgId: uuid }],
    ['creatorId', { creatorId: userId }],
    ['slug', { slug: 'first' }],
  ])('accepts a query scoped by %s alone', (_scope, query) => {
    expect(publicContentQuerySchema.safeParse(query).success).toBe(true);
  });

  it('refuses a query with no scope', () => {
    const result = publicContentQuerySchema.safeParse({ sort: 'newest' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['orgId']);
  });

  // A creator-only read spans their orgs; a personal-only category match
  // would silently drop all their org content.
  it('refuses a category without an org', () => {
    const result = publicContentQuerySchema.safeParse({
      creatorId: userId,
      category: 'breathwork',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['category']);
  });

  it('accepts a category within an org', () => {
    expect(
      publicContentQuerySchema.safeParse({
        orgId: uuid,
        category: 'breathwork',
      }).success
    ).toBe(true);
  });
});

// users.id is BetterAuth text (32 alphanumerics), never a uuid. Both creatorId
// filters first validated it as a uuid, so they refused every real creator:
// the profile's public list and /explore's creator filter (browse) 400'd.
describe('Codex-osuqt: a creatorId filter takes a user id, not a uuid', () => {
  const userId = 'a62da3ad5c94736a88f90ff5c666143c';

  it.each([
    ['publicContentQuerySchema', publicContentQuerySchema],
    ['contentQuerySchema (studio list, /explore browse)', contentQuerySchema],
  ])('%s accepts a BetterAuth user id', (_name, schema) => {
    expect(schema.safeParse({ creatorId: userId }).success).toBe(true);
  });

  it.each([
    ['a cache-key delimiter', 'x:feat:true'],
    ['a path', '../etc'],
    ['an empty string', ''],
  ])('refuses %s as a creatorId', (_what, creatorId) => {
    expect(publicContentQuerySchema.safeParse({ creatorId }).success).toBe(
      false
    );
    expect(contentQuerySchema.safeParse({ creatorId }).success).toBe(false);
  });
});

// The org id keys a KV cache that publish and org delete invalidate under the
// lowercase DB id. Postgres matches an uppercase uuid, so an uppercase read
// found the real rows and cached them where no invalidation reached.
describe('Codex-osuqt: a public orgId is lowercased', () => {
  const upper = '4D111111-1111-4111-8111-111111111111';

  it('lowercases an uppercase org id', () => {
    const result = publicContentQuerySchema.parse({ orgId: upper });

    expect(result.orgId).toBe(upper.toLowerCase());
  });

  it('still refuses an org id that is not a uuid', () => {
    expect(
      publicContentQuerySchema.safeParse({ orgId: 'not-a-uuid' }).success
    ).toBe(false);
  });
});

// Postgres refuses NUL in text, so one in a search, slug or topic from a URL
// was a 500 and an error-level log, whichever caller sent it. Free text drops
// it; an exact-match identifier refuses it, because a rewritten one named a
// different row (`a\0b` as `ab`) or none (`\0` as '', which dropped the slug
// filter and answered a by-slug lookup with the whole catalogue).
describe('Codex-osuqt: NUL at the schema edge', () => {
  it('drops a NUL from a public search', () => {
    const result = publicContentQuerySchema.parse({
      orgId: '4d111111-1111-4111-8111-111111111111',
      search: 'ps\0alm',
    });

    expect(result.search).toBe('psalm');
  });

  it.each(['a\0b', '\0'])('refuses a NUL in a public slug (%j)', (slug) => {
    expect(
      publicContentQuerySchema.safeParse({
        orgId: '4d111111-1111-4111-8111-111111111111',
        slug,
      }).success
    ).toBe(false);
  });

  it('refuses a NUL in a browse category', () => {
    expect(contentQuerySchema.safeParse({ category: 'ritu\0al' }).success).toBe(
      false
    );
  });

  it('still trims a search after dropping the NUL', () => {
    expect(
      publicContentQuerySchema.parse({ slug: 'x', search: '\0 psalm ' }).search
    ).toBe('psalm');
  });
});

// The public list and the signed-in browse list accept the same topics, so a
// topic that works signed out works on explore's signed-in sorts too.
describe('Codex-osuqt: one topic slug rule', () => {
  it('accepts a unicode topic slug and refuses a cache-key delimiter', () => {
    expect(topicSlugSchema.safeParse('café-del-mar').success).toBe(true);
    expect(topicSlugSchema.safeParse('x:feat:true').success).toBe(false);
  });

  it('lets browse take a topic as long as the column (120)', () => {
    expect(
      contentQuerySchema.safeParse({ category: 'a'.repeat(120) }).success
    ).toBe(true);
    expect(
      contentQuerySchema.safeParse({ category: 'a'.repeat(121) }).success
    ).toBe(false);
  });
});

// The web `getPublicContent` remote query is a public endpoint. An argument it
// accepts but the API refuses came back as a 500 logged at error level; a
// hand-copied schema had drifted to accept a NUL slug and any page.
describe('Codex-osuqt: the remote query refuses what the API refuses', () => {
  const orgId = '4d111111-1111-4111-8111-111111111111';

  it('accepts what the org landing and explore send', () => {
    expect(
      publicContentArgsSchema.safeParse({
        orgId,
        page: 2,
        limit: 12,
        sort: 'newest',
        category: 'café-del-mar',
        search: 'psalm',
        featured: true,
      }).success
    ).toBe(true);
  });

  it.each([
    ['a NUL slug', { slug: '\0' }],
    ['a slug carrying a NUL', { slug: 'a\0b' }],
    ['a slug past the limit', { slug: 'a'.repeat(501) }],
    ['a page past the last', { page: 1001 }],
    ['a fractional page', { page: 1.5 }],
    ['a cache-key delimiter in a topic', { category: 'x:feat:true' }],
    ['a topic past the column', { category: 'a'.repeat(121) }],
  ])('refuses %s, as the API does', (_label, extra) => {
    const args = { orgId, ...extra };

    expect(publicContentArgsSchema.safeParse(args).success).toBe(false);
    expect(publicContentQuerySchema.safeParse(args).success).toBe(false);
  });

  // The API caps an oversized page silently; only our pages call the remote,
  // so one there is our bug and is refused.
  it('refuses a limit the API would cap', () => {
    expect(
      publicContentArgsSchema.safeParse({ orgId, limit: 51 }).success
    ).toBe(false);
    expect(publicContentQuerySchema.parse({ orgId, limit: 51 }).limit).toBe(50);
  });

  it('lowercases the org id, as the API keys its cache', () => {
    expect(
      publicContentArgsSchema.parse({ orgId: orgId.toUpperCase() }).orgId
    ).toBe(orgId);
  });
});

/** `POST /api/content/:id/categories` (Codex-a6ofh.3.3): add, never replace. */
describe('addContentCategoriesSchema', () => {
  const ids = (n: number) =>
    Array.from(
      { length: n },
      (_, i) => `7c000000-0000-4000-8000-${String(i).padStart(12, '0')}`
    );

  it('takes one to 20 category ids', () => {
    expect(
      addContentCategoriesSchema.safeParse({ categoryIds: ids(1) }).success
    ).toBe(true);
    expect(
      addContentCategoriesSchema.safeParse({ categoryIds: ids(20) }).success
    ).toBe(true);
  });

  it('refuses none, more than 20, and an id that is no uuid', () => {
    for (const categoryIds of [[], ids(21), ['tutorials']]) {
      expect(
        addContentCategoriesSchema.safeParse({ categoryIds }).success
      ).toBe(false);
    }
    expect(addContentCategoriesSchema.safeParse({}).success).toBe(false);
  });
});

/** The content list's bulk actions (Codex-a6ofh.3.5, owner D-b3). */
describe('contentBulkSchema', () => {
  const ids = (n: number) =>
    Array.from(
      { length: n },
      (_, i) => `5b000000-0000-4000-8000-${String(i).padStart(12, '0')}`
    );

  it('takes one to 15 pieces', () => {
    expect(contentBulkSchema.safeParse({ ids: ids(1) }).success).toBe(true);
    expect(contentBulkSchema.safeParse({ ids: ids(15) }).success).toBe(true);
  });

  it('refuses none, a sixteenth, a repeat and an id that is no uuid', () => {
    const [first = ''] = ids(1);
    for (const sent of [[], ids(16), [first, first], ['draft-video']]) {
      expect(contentBulkSchema.safeParse({ ids: sent }).success).toBe(false);
    }
  });

  it('takes 1 to 20 categories with the pieces', () => {
    const categoryIds = ids(2);
    expect(
      contentBulkCategoriesSchema.safeParse({ ids: ids(3), categoryIds })
        .success
    ).toBe(true);
    expect(
      contentBulkCategoriesSchema.safeParse({ ids: ids(3), categoryIds: [] })
        .success
    ).toBe(false);
  });
});

/** Who can watch, and nothing else (owner D-b2). */
describe('contentAccessGroupSchema', () => {
  it('takes an access kind as the editor sends it', () => {
    expect(
      contentAccessGroupSchema.safeParse({
        isFree: false,
        isPurchasable: true,
        priceCents: 1200,
        isFollowerGated: false,
        isTeamOnly: false,
      }).success
    ).toBe(true);
  });

  it('refuses a field that is not access, so a title cannot ride along', () => {
    expect(
      contentAccessGroupSchema.safeParse({ isFree: true, title: 'New' }).success
    ).toBe(false);
  });

  it('refuses nothing at all', () => {
    expect(contentAccessGroupSchema.safeParse({}).success).toBe(false);
  });

  it('holds every cross-field rule an update is held to', () => {
    for (const access of [
      // A price is a gate: a priced piece is never free.
      { isFree: true, priceCents: 500 },
      // Tiers beside a gate the decision applies first.
      { isTierGated: true, isFollowerGated: true },
      // A closed tier piece is never free.
      { isTierGated: true, isFree: true },
      // Non-free with no gate at all would read as public.
      { isFree: false },
    ]) {
      expect(contentAccessGroupSchema.safeParse(access).success).toBe(false);
      expect(updateContentSchema.safeParse(access).success).toBe(false);
    }
  });

  it('goes inside the bulk body as `access`', () => {
    expect(
      contentBulkAccessSchema.safeParse({
        ids: ['5b000000-0000-4000-8000-000000000001'],
        access: { isFree: true, isPurchasable: false, priceCents: null },
      }).success
    ).toBe(true);
  });
});

// Codex-4mxee.3.5: the fields the Home's places ask of the public list.
describe('publicContentQuerySchema · popular and publishedAfter', () => {
  const orgId = '6f000000-0000-4000-8000-000000000001';

  it('takes sort=popular', () => {
    expect(
      publicContentQuerySchema.parse({ orgId, sort: 'popular' }).sort
    ).toBe('popular');
  });

  it('takes publishedAfter as an ISO date-time, as a Date', () => {
    const parsed = publicContentQuerySchema.parse({
      orgId,
      publishedAfter: '2026-12-01T09:00:00.000Z',
    });
    expect(parsed.publishedAfter).toEqual(new Date('2026-12-01T09:00:00.000Z'));
  });

  it('leaves publishedAfter out when not sent', () => {
    expect(publicContentQuerySchema.parse({ orgId }).publishedAfter).toBe(
      undefined
    );
  });

  it('refuses a publishedAfter that is not a date', () => {
    expect(
      publicContentQuerySchema.safeParse({ orgId, publishedAfter: 'yesterday' })
        .success
    ).toBe(false);
  });
});
