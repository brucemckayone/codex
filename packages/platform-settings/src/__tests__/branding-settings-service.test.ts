/**
 * Branding Settings Service Tests
 *
 * Tests for BrandingSettingsService covering:
 * - get() returns defaults when no row exists
 * - get() returns stored values
 * - update() creates via upsert
 * - update() partial updates work
 * - Logo upload/delete operations
 */

import type { R2Service } from '@codex/cloudflare-clients';
import { MIME_TYPES } from '@codex/constants';
import { schema } from '@codex/database';
import {
  createTestMediaItemInput,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  takeFirst,
  teardownTestDatabase,
} from '@codex/test-utils';
import { DEFAULT_BRANDING, emailLogoKey } from '@codex/validation';
import { eq, sql } from 'drizzle-orm';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { InvalidFileTypeError } from '../errors';
import { BrandingSettingsService } from '../services/branding-settings-service';

// Mock sanitizeSvgContent with a deterministic stub. The job of these tests
// is to verify that uploadLogo CALLS sanitizeSvgContent when MIME is SVG; the
// sanitiser itself is tested in packages/validation/src/__tests__/
// (svg-sanitization.test.ts under Node, svg-sanitize.workerd.test.ts on
// workerd).
vi.mock('@codex/validation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@codex/validation')>();
  return {
    ...actual,
    sanitizeSvgContent: vi.fn(async (svgText: string): Promise<string> => {
      // Simulate stripping <script>...</script> and event handler attributes.
      // Matches the real sanitiser's observable behaviour for the tests below.
      return svgText
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/\s+on\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi, '');
    }),
  };
});

/**
 * Helper to create valid image file data for testing
 * Uses real PNG/JPEG magic numbers for content validation
 */
function createValidImageBuffer(
  mimeType: string,
  sizeBytes = 1024
): ArrayBuffer {
  const buffer = new ArrayBuffer(sizeBytes);
  const view = new Uint8Array(buffer);

  // Add magic numbers based on MIME type
  // Add magic numbers based on MIME type
  if (mimeType === MIME_TYPES.IMAGE.PNG) {
    // PNG magic number: 89 50 4E 47 0D 0A 1A 0A
    const pngHeader = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    pngHeader.forEach((byte, i) => {
      view[i] = byte;
    });
  } else if (mimeType === MIME_TYPES.IMAGE.JPEG) {
    // JPEG magic number: FF D8 FF
    const jpegHeader = [0xff, 0xd8, 0xff];
    jpegHeader.forEach((byte, i) => {
      view[i] = byte;
    });
  } else if (mimeType === MIME_TYPES.IMAGE.WEBP) {
    // WebP: RIFF....WEBP
    const riff = [0x52, 0x49, 0x46, 0x46]; // RIFF
    const webp = [0x57, 0x45, 0x42, 0x50]; // WEBP
    riff.forEach((byte, i) => {
      view[i] = byte;
    });
    webp.forEach((byte, i) => {
      view[i + 8] = byte;
    });
  } else if (mimeType === MIME_TYPES.IMAGE.SVG) {
    // SVG: starts with <?xml or <svg
    const svg = '<?xml version="1.0"?><svg></svg>';
    const encoder = new TextEncoder();
    const encoded = encoder.encode(svg);
    encoded.forEach((byte, i) => {
      view[i] = byte;
    });
  }

  return buffer;
}

describe('BrandingSettingsService', () => {
  let db: Database;
  let organizationId: string;

  beforeAll(async () => {
    db = setupTestDatabase();

    // Create a test organization
    const org = takeFirst(
      await db
        .insert(schema.organizations)
        .values({
          id: crypto.randomUUID(),
          name: 'Test Organization',
          slug: `test-org-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning()
    );
    organizationId = org.id;
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    // Clean up settings tables before each test
    await db
      .delete(schema.brandingSettings)
      .where(eq(schema.brandingSettings.organizationId, organizationId));
    await db
      .delete(schema.platformSettings)
      .where(eq(schema.platformSettings.organizationId, organizationId));
  });

  function createService(r2?: ReturnType<typeof createMockR2>) {
    return new BrandingSettingsService({
      db,
      environment: 'test',
      organizationId,
      r2: r2 as unknown as R2Service,
      r2PublicUrlBase: 'https://cdn.example.com',
    });
  }

  function createMockR2() {
    return {
      put: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
      get: vi.fn(),
      list: vi.fn(),
      putJson: vi.fn(),
      generateSignedUrl: vi.fn(),
    };
  }

  describe('get()', () => {
    it('reads a stored radius that is not a number as the 0.5 default', async () => {
      await db.insert(schema.platformSettings).values({ organizationId });
      await db
        .insert(schema.brandingSettings)
        // radius_value is varchar(10). 'abc' fits, and parseFloat reads no
        // number from it ('1rem' would read as 1).
        .values({ organizationId, radiusValue: 'abc' });

      expect((await createService().get()).radiusValue).toBe(0.5);
    });

    it('should return defaults when no branding settings exist', async () => {
      const service = createService();

      const result = await service.get();

      expect(result).toEqual(DEFAULT_BRANDING);
    });

    it('should return stored values when branding settings exist', async () => {
      const service = createService();

      // First, create platform settings hub row
      await db.insert(schema.platformSettings).values({
        organizationId,
      });

      // Insert branding settings
      await db.insert(schema.brandingSettings).values({
        organizationId,
        primaryColorHex: '#FF5733',
        logoUrl: 'https://example.com/logo.png',
      });

      const result = await service.get();

      expect(result.primaryColorHex).toBe('#FF5733');
      expect(result.logoUrl).toBe('https://example.com/logo.png');
    });
  });

  describe('update()', () => {
    it('keeps a radius of 0, the "Sharp" end (Codex-jxa7t)', async () => {
      const service = createService();

      const saved = await service.update({ radiusValue: 0 });

      expect(saved.radiusValue).toBe(0);
      expect((await service.get()).radiusValue).toBe(0);
    });

    it('should create branding settings via upsert when none exist', async () => {
      const service = createService();

      const result = await service.update({ primaryColorHex: '#123456' });

      expect(result.primaryColorHex).toBe('#123456');
      expect(result.logoUrl).toBeNull();

      // Verify database state
      const dbRow = takeFirst(
        await db
          .select()
          .from(schema.brandingSettings)
          .where(eq(schema.brandingSettings.organizationId, organizationId))
      );
      expect(dbRow.primaryColorHex).toBe('#123456');
    });

    it('should update existing branding settings', async () => {
      const service = createService();

      // Create initial settings
      await db.insert(schema.platformSettings).values({ organizationId });
      await db.insert(schema.brandingSettings).values({
        organizationId,
        primaryColorHex: '#AABBCC',
      });

      // Update
      const result = await service.update({ primaryColorHex: '#112233' });

      expect(result.primaryColorHex).toBe('#112233');
    });

    it('should return current state when no updates provided', async () => {
      const service = createService();

      // Create initial settings
      await db.insert(schema.platformSettings).values({ organizationId });
      await db.insert(schema.brandingSettings).values({
        organizationId,
        primaryColorHex: '#DDEEFF',
      });

      // Update with empty object
      const result = await service.update({});

      expect(result.primaryColorHex).toBe('#DDEEFF');
    });

    it('should create platform settings hub row if not exists', async () => {
      const service = createService();

      await service.update({ primaryColorHex: '#ABCDEF' });

      // Verify hub row exists
      const hubRow = takeFirst(
        await db
          .select()
          .from(schema.platformSettings)
          .where(eq(schema.platformSettings.organizationId, organizationId))
      );
      expect(hubRow).toBeDefined();
    });
  });

  describe('uploadLogo()', () => {
    it('should throw error when R2 not configured', async () => {
      const service = createService(); // No R2

      await expect(
        service.uploadLogo({
          buffer: new ArrayBuffer(100),
          mimeType: MIME_TYPES.IMAGE.PNG,
          size: 100,
        })
      ).rejects.toThrow('R2 service not configured for logo uploads');
    });

    it('should reject invalid MIME types', async () => {
      const mockR2 = createMockR2();
      const service = createService(mockR2);

      await expect(
        service.uploadLogo({
          buffer: new ArrayBuffer(100),
          mimeType: 'application/pdf',
          size: 100,
        })
      ).rejects.toThrow(InvalidFileTypeError);
    });

    it.skip('file size validation moved to @codex/validation validateLogoUpload()', async () => {
      // NOTE: File size validation now happens in @codex/validation validateLogoUpload()
      // before the service is called. See packages/validation/src/schemas/file-upload.ts
      // and packages/validation/src/__tests__/svg-sanitization.test.ts for validation tests.
    });

    it('should upload logo and update database', async () => {
      const mockR2 = createMockR2();
      const service = createService(mockR2);

      const fileData = createValidImageBuffer(MIME_TYPES.IMAGE.PNG, 1024);
      const result = await service.uploadLogo({
        buffer: fileData,
        mimeType: MIME_TYPES.IMAGE.PNG,
        size: 1024,
      });

      // Verify R2 was called.
      //
      // `logos/{orgId}/logo.{ext}` is deterministic and overwritten in place,
      // so the stored header may not license a cache to reuse the bytes
      // without asking. This pinned `public, max-age=31536000` until
      // Codex-p3rre — a year in which a replaced logo kept serving the old
      // image, with no version query in the URL and no purge path.
      expect(mockR2.put).toHaveBeenCalledWith(
        expect.stringContaining(`logos/${organizationId}/logo.png`),
        fileData,
        undefined,
        expect.objectContaining({
          contentType: MIME_TYPES.IMAGE.PNG,
          cacheControl: 'public, max-age=3600, must-revalidate',
        })
      );

      // Verify result
      expect(result.logoUrl).toContain(`logos/${organizationId}/logo.png`);
    });

    it('should delete old logo before uploading new one', async () => {
      const mockR2 = createMockR2();
      const service = createService(mockR2);

      // Create existing logo
      await db.insert(schema.platformSettings).values({ organizationId });
      await db.insert(schema.brandingSettings).values({
        organizationId,
        logoUrl: 'https://old.com/logo.png',
        logoR2Path: 'logos/old/logo.png',
        primaryColorHex: DEFAULT_BRANDING.primaryColorHex,
      });

      // Upload new logo
      await service.uploadLogo({
        buffer: createValidImageBuffer(MIME_TYPES.IMAGE.JPEG, 1024),
        mimeType: MIME_TYPES.IMAGE.JPEG,
        size: 1024,
      });

      // Verify old logo was deleted
      expect(mockR2.delete).toHaveBeenCalledWith('logos/old/logo.png');
    });

    it('should handle different image types correctly', async () => {
      const mockR2 = createMockR2();
      const service = createService(mockR2);

      // Test PNG
      await service.uploadLogo({
        buffer: createValidImageBuffer(MIME_TYPES.IMAGE.PNG, 100),
        mimeType: MIME_TYPES.IMAGE.PNG,
        size: 100,
      });
      expect(mockR2.put).toHaveBeenLastCalledWith(
        expect.stringContaining('.png'),
        expect.anything(),
        undefined,
        expect.anything()
      );

      // Reset and test JPEG
      mockR2.put.mockClear();
      await service.uploadLogo({
        buffer: createValidImageBuffer(MIME_TYPES.IMAGE.JPEG, 100),
        mimeType: MIME_TYPES.IMAGE.JPEG,
        size: 100,
      });
      expect(mockR2.put).toHaveBeenLastCalledWith(
        expect.stringContaining('.jpg'),
        expect.anything(),
        undefined,
        expect.anything()
      );

      // Reset and test WebP
      mockR2.put.mockClear();
      await service.uploadLogo({
        buffer: createValidImageBuffer(MIME_TYPES.IMAGE.WEBP, 100),
        mimeType: MIME_TYPES.IMAGE.WEBP,
        size: 100,
      });
      expect(mockR2.put).toHaveBeenLastCalledWith(
        expect.stringContaining('.webp'),
        expect.anything(),
        undefined,
        expect.anything()
      );
    });

    // ── SVG sanitization (Codex-06ygy) ──────────────────────────────────────
    // Security: SVG uploads must be sanitized before hitting R2.
    // Unsanitized SVGs are stored XSS vectors when loaded via <object>,
    // <iframe>, direct URL, or inline rendering.

    it('strips <script> tags from SVG uploads (XSS prevention)', async () => {
      const mockR2 = createMockR2();
      const service = createService(mockR2);

      const malicious =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
        '<script>alert(document.cookie)</script>' +
        '<circle cx="50" cy="50" r="40" fill="red"/>' +
        '</svg>';
      const maliciousBuffer = new TextEncoder().encode(malicious)
        .buffer as ArrayBuffer;

      await service.uploadLogo({
        buffer: maliciousBuffer,
        mimeType: MIME_TYPES.IMAGE.SVG,
        size: maliciousBuffer.byteLength,
      });

      // Capture the buffer that was actually written to R2
      expect(mockR2.put).toHaveBeenCalled();
      const [, writtenBuffer] = mockR2.put.mock.calls[0]!;
      const writtenSvg = new TextDecoder().decode(
        new Uint8Array(writtenBuffer as ArrayBuffer)
      );

      // Script must be stripped
      expect(writtenSvg).not.toContain('<script>');
      expect(writtenSvg).not.toContain('alert(');
      // Legitimate content preserved
      expect(writtenSvg).toContain('<circle');
    });

    it('strips event handler attributes (onload, onclick) from SVG uploads', async () => {
      const mockR2 = createMockR2();
      const service = createService(mockR2);

      const malicious =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="alert(1)">' +
        '<circle cx="50" cy="50" r="40" onclick="alert(2)"/>' +
        '</svg>';
      const buffer = new TextEncoder().encode(malicious).buffer as ArrayBuffer;

      await service.uploadLogo({
        buffer,
        mimeType: MIME_TYPES.IMAGE.SVG,
        size: buffer.byteLength,
      });

      const [, writtenBuffer] = mockR2.put.mock.calls[0]!;
      const writtenSvg = new TextDecoder().decode(
        new Uint8Array(writtenBuffer as ArrayBuffer)
      );

      expect(writtenSvg).not.toMatch(/on\w+\s*=/i);
    });

    it('preserves legitimate SVG content through sanitization', async () => {
      const mockR2 = createMockR2();
      const service = createService(mockR2);

      const cleanSvg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' +
        '<path d="M12 2L2 7l10 5 10-5-10-5z" fill="currentColor"/>' +
        '</svg>';
      const buffer = new TextEncoder().encode(cleanSvg).buffer as ArrayBuffer;

      await service.uploadLogo({
        buffer,
        mimeType: MIME_TYPES.IMAGE.SVG,
        size: buffer.byteLength,
      });

      const [, writtenBuffer] = mockR2.put.mock.calls[0]!;
      const writtenSvg = new TextDecoder().decode(
        new Uint8Array(writtenBuffer as ArrayBuffer)
      );

      // Structural elements preserved
      expect(writtenSvg).toContain('<svg');
      expect(writtenSvg).toContain('<path');
      expect(writtenSvg).toContain('viewBox="0 0 24 24"');
      expect(writtenSvg).toContain('M12 2L2 7l10 5 10-5-10-5z');
    });

    it('gives SVG a revalidating one-hour window', async () => {
      // SVGs are stored at a fixed key (logos/{orgId}/logo.svg); a long window
      // would trap re-uploads behind the CDN. This was the ONLY branch that got
      // it right until Codex-p3rre gave raster the same policy — the key shape
      // is identical for both, so one decision covers both.
      const mockR2 = createMockR2();
      const service = createService(mockR2);

      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg"><circle r="10"/></svg>';
      const buffer = new TextEncoder().encode(svg).buffer as ArrayBuffer;

      await service.uploadLogo({
        buffer,
        mimeType: MIME_TYPES.IMAGE.SVG,
        size: buffer.byteLength,
      });

      expect(mockR2.put).toHaveBeenCalledWith(
        expect.stringContaining('.svg'),
        expect.anything(),
        undefined,
        expect.objectContaining({
          contentType: MIME_TYPES.IMAGE.SVG,
          cacheControl: 'public, max-age=3600, must-revalidate',
        })
      );
    });

    it('gives raster the same revalidating window, not a year', async () => {
      // THIS TEST USED TO ENFORCE THE DEFECT. It was
      // "keeps 1-year cache-control for raster (regression guard)", guarding
      // `public, max-age=31536000` on the grounds that a distinct file
      // extension per MIME type prevented stale reads. It does not: replacing a
      // PNG with a PNG overwrites `logos/{orgId}/logo.png` in place, and the
      // URL carries no version or hash, so the viewer kept the superseded logo
      // for up to a year with no purge path (Codex-p3rre). What is guarded now
      // is the inverse — that the raster branch may not drift back to a long or
      // unrevalidatable window.
      const mockR2 = createMockR2();
      const service = createService(mockR2);

      await service.uploadLogo({
        buffer: createValidImageBuffer(MIME_TYPES.IMAGE.PNG, 100),
        mimeType: MIME_TYPES.IMAGE.PNG,
        size: 100,
      });

      expect(mockR2.put).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        undefined,
        expect.objectContaining({
          cacheControl: 'public, max-age=3600, must-revalidate',
        })
      );
    });
  });

  describe('deleteLogo()', () => {
    it('should throw error when R2 not configured', async () => {
      const service = createService(); // No R2

      await expect(service.deleteLogo()).rejects.toThrow(
        'R2 service not configured for logo operations'
      );
    });

    it('should delete logo from R2 and update database', async () => {
      const mockR2 = createMockR2();
      const service = createService(mockR2);

      // Create existing logo
      await db.insert(schema.platformSettings).values({ organizationId });
      await db.insert(schema.brandingSettings).values({
        organizationId,
        logoUrl: 'https://cdn.example.com/logos/test/logo.png',
        logoR2Path: 'logos/test/logo.png',
        primaryColorHex: '#3B82F6',
      });

      const result = await service.deleteLogo();

      // Verify R2 delete was called
      expect(mockR2.delete).toHaveBeenCalledWith('logos/test/logo.png');

      // Verify logo is cleared
      expect(result.logoUrl).toBeNull();
    });

    it('should handle case when no logo exists', async () => {
      const mockR2 = createMockR2();
      const service = createService(mockR2);

      // No logo exists
      const result = await service.deleteLogo();

      // Should not throw, just return defaults
      expect(result.logoUrl).toBeNull();
      expect(mockR2.delete).not.toHaveBeenCalled();
    });

    // ── Upload/delete round-trip (Codex-z520h) ──────────────────────────────
    //
    // THE INVARIANT: `deleteLogo()` removes EXACTLY the set of R2 objects
    // `uploadLogo()` wrote, for every MIME branch, and the one small copy that
    // `ImageProcessingService.emailLogo` makes of a logo. It holds today only because
    // `uploadLogo` writes ONE object per org and stores that whole key in
    // `logoR2Path`, so `r2.delete(logoR2Path)` is complete — and nothing said
    // so. `r2.delete` is a SINGLE-object delete with no prefix form, so the day
    // someone adds a size ladder to `uploadLogo` (which the removed
    // `ImageProcessingService.processOrgLogo` had, writing sm/md/lg) the extra
    // variants would be stranded in R2 forever with no orphan record. These two
    // cases compare the delete set against the put set rather than against a
    // hard-coded key, so that change fails here instead of leaking silently.
    it.each([
      ['raster', MIME_TYPES.IMAGE.PNG],
      ['SVG', MIME_TYPES.IMAGE.SVG],
    ])('deleteLogo removes every object uploadLogo wrote (%s)', async (_label, mimeType) => {
      const mockR2 = createMockR2();
      const service = createService(mockR2);

      await service.uploadLogo({
        buffer: createValidImageBuffer(mimeType, 256),
        mimeType,
        size: 256,
      });

      const written = mockR2.put.mock.calls.map((call) => call[0] as string);
      expect(written.length).toBeGreaterThan(0);

      mockR2.delete.mockClear();
      await service.deleteLogo();

      const removed = mockR2.delete.mock.calls.map((call) => call[0] as string);
      expect([...removed].sort()).toEqual(
        [...written, emailLogoKey(organizationId)].sort()
      );
    });

    it('a new logo takes the small copy of the last one with it, and a first has none', async () => {
      const mockR2 = createMockR2();
      const service = createService(mockR2);
      const upload = () =>
        service.uploadLogo({
          buffer: createValidImageBuffer(MIME_TYPES.IMAGE.PNG, 256),
          mimeType: MIME_TYPES.IMAGE.PNG,
          size: 256,
        });
      await upload();
      expect(mockR2.delete).not.toHaveBeenCalled();
      await upload();
      expect(mockR2.delete.mock.calls).toEqual([
        [emailLogoKey(organizationId)],
      ]);

      // It is never served once the logo has changed, so it stops nothing.
      mockR2.delete.mockRejectedValue(new Error('R2 error'));
      expect((await upload()).logoUrl).toContain('/logo.png');
    });

    it('should continue if R2 delete fails', async () => {
      const mockR2 = createMockR2();
      mockR2.delete.mockRejectedValue(new Error('R2 error'));
      const service = createService(mockR2);

      // Create existing logo
      await db.insert(schema.platformSettings).values({ organizationId });
      await db.insert(schema.brandingSettings).values({
        organizationId,
        logoUrl: 'https://cdn.example.com/logos/test/logo.png',
        logoR2Path: 'logos/test/logo.png',
        primaryColorHex: '#3B82F6',
      });

      // Should not throw even if R2 fails
      const result = await service.deleteLogo();

      expect(result.logoUrl).toBeNull();
    });
  });

  // ── A failed R2 delete must leave the key nameable (Codex-r85jo.5) ────────
  //
  // Every logo R2 failure used to be logged and dropped. Once the row stopped
  // naming the key, nothing in the system could, so the object leaked
  // permanently. The recorder here writes to the REAL orphaned_image_files
  // table, so its CHECK constraints (image type 'logo', entity type
  // 'organization') are part of what is asserted.
  describe('logo R2 failures (Codex-r85jo.5)', () => {
    const recorder = {
      recordOrphanedFiles: vi.fn(
        async (
          inputs: {
            r2Key: string;
            imageType: 'logo';
            entityId: string;
            entityType: 'organization';
          }[]
        ) =>
          db
            .insert(schema.orphanedImageFiles)
            .values(
              inputs.map((i) => ({
                r2Key: i.r2Key,
                imageType: i.imageType,
                originalEntityId: i.entityId,
                originalEntityType: i.entityType,
              }))
            )
            .returning({ id: schema.orphanedImageFiles.id })
      ),
    };

    function createRecordingService(
      r2: ReturnType<typeof createMockR2>,
      database: Database = db
    ) {
      return new BrandingSettingsService({
        db: database,
        environment: 'test',
        organizationId,
        r2: r2 as unknown as R2Service,
        r2PublicUrlBase: 'https://cdn.example.com',
        orphanRecorder: recorder,
      });
    }

    async function orphansFor(r2Key: string) {
      return db
        .select()
        .from(schema.orphanedImageFiles)
        .where(eq(schema.orphanedImageFiles.r2Key, r2Key));
    }

    async function seedLogo(r2Path: string) {
      await db.insert(schema.platformSettings).values({ organizationId });
      await db.insert(schema.brandingSettings).values({
        organizationId,
        logoUrl: `https://cdn.example.com/${r2Path}`,
        logoR2Path: r2Path,
        primaryColorHex: '#3B82F6',
      });
    }

    beforeEach(async () => {
      recorder.recordOrphanedFiles.mockClear();
      await db
        .delete(schema.orphanedImageFiles)
        .where(eq(schema.orphanedImageFiles.originalEntityId, organizationId));
    });

    it('deleteLogo records the key when the R2 delete fails, then clears the row', async () => {
      const key = `logos/${organizationId}/logo.png`;
      await seedLogo(key);
      const mockR2 = createMockR2();
      mockR2.delete.mockRejectedValue(new Error('R2 error'));

      const result = await createRecordingService(mockR2).deleteLogo();

      expect(result.logoUrl).toBeNull();
      const [orphan] = await orphansFor(key);
      expect(orphan).toBeDefined();
      expect(orphan!.status).toBe('pending');
      expect(orphan!.imageType).toBe('logo');
      expect(orphan!.originalEntityId).toBe(organizationId);
      expect(orphan!.originalEntityType).toBe('organization');
    });

    it('deleteLogo records nothing when the R2 delete succeeds', async () => {
      const key = `logos/${organizationId}/logo.png`;
      await seedLogo(key);

      await createRecordingService(createMockR2()).deleteLogo();

      expect(recorder.recordOrphanedFiles).not.toHaveBeenCalled();
      expect(await orphansFor(key)).toHaveLength(0);
    });

    it('deleteLogo still clears the row when recording the orphan also fails', async () => {
      await seedLogo(`logos/${organizationId}/logo.png`);
      const mockR2 = createMockR2();
      mockR2.delete.mockRejectedValue(new Error('R2 error'));
      recorder.recordOrphanedFiles.mockRejectedValueOnce(new Error('db down'));

      const result = await createRecordingService(mockR2).deleteLogo();

      expect(result.logoUrl).toBeNull();
    });

    it('a replacement records the OLD key when its R2 delete fails', async () => {
      const oldKey = `logos/${organizationId}/logo.png`;
      await seedLogo(oldKey);
      const mockR2 = createMockR2();
      mockR2.delete.mockRejectedValue(new Error('R2 error'));

      const result = await createRecordingService(mockR2).uploadLogo({
        buffer: createValidImageBuffer(MIME_TYPES.IMAGE.JPEG, 256),
        mimeType: MIME_TYPES.IMAGE.JPEG,
        size: 256,
      });

      expect(result.logoUrl).toContain('logo.jpg');
      expect(await orphansFor(oldKey)).toHaveLength(1);
    });

    // A db whose branding_settings write rejects, while every other call
    // (including the platform_settings hub upsert) reaches the real database.
    function dbFailingBrandingWrite(): Database {
      return new Proxy(db, {
        get(target, prop, receiver) {
          if (prop === 'insert') {
            return (table: unknown) => {
              if (table === schema.brandingSettings) {
                const reject = async () => {
                  throw new Error('db down');
                };
                return {
                  values: () => ({
                    onConflictDoUpdate: () => ({ returning: reject }),
                  }),
                };
              }
              return target.insert(table as never);
            };
          }
          return Reflect.get(target, prop, receiver);
        },
      });
    }

    it('a same-type replacement whose DB write fails does NOT delete the key the row still addresses', async () => {
      // Same MIME type, so the new logo was written to the key the row
      // already points at. Compensation deleting it would remove the live
      // logo.
      const key = `logos/${organizationId}/logo.png`;
      await seedLogo(key);
      const mockR2 = createMockR2();

      await expect(
        createRecordingService(mockR2, dbFailingBrandingWrite()).uploadLogo({
          buffer: createValidImageBuffer(MIME_TYPES.IMAGE.PNG, 256),
          mimeType: MIME_TYPES.IMAGE.PNG,
          size: 256,
        })
      ).rejects.toThrow('db down');

      expect(mockR2.put).toHaveBeenCalledWith(
        key,
        expect.anything(),
        undefined,
        expect.anything()
      );
      expect(mockR2.delete).not.toHaveBeenCalled();
    });

    it('a first upload whose DB write fails compensates, and records the key if that delete fails', async () => {
      const key = `logos/${organizationId}/logo.png`;
      const mockR2 = createMockR2();
      mockR2.delete.mockRejectedValue(new Error('R2 error'));

      await expect(
        createRecordingService(mockR2, dbFailingBrandingWrite()).uploadLogo({
          buffer: createValidImageBuffer(MIME_TYPES.IMAGE.PNG, 256),
          mimeType: MIME_TYPES.IMAGE.PNG,
          size: 256,
        })
      ).rejects.toThrow('db down');

      expect(mockR2.delete).toHaveBeenCalledWith(key);
      expect(await orphansFor(key)).toHaveLength(1);
    });
  });

  // The intro film (Codex-376dl): picked from the creator's own finished
  // videos in the brand studio, and only its id is stored.
  describe('linkIntroVideo()', () => {
    async function seedMedia(
      overrides: Parameters<typeof createTestMediaItemInput>[1]
    ) {
      const [creatorId] = await seedTestUsers(db, 1);
      const media = takeFirst(
        await db
          .insert(schema.mediaItems)
          .values(createTestMediaItemInput(creatorId, overrides))
          .returning()
      );
      return { creatorId, mediaItemId: media.id };
    }

    async function storedRow() {
      return takeFirst(
        await db
          .select()
          .from(schema.brandingSettings)
          .where(eq(schema.brandingSettings.organizationId, organizationId))
      );
    }

    it('links a ready video and stores only its id', async () => {
      const { creatorId, mediaItemId } = await seedMedia({ status: 'ready' });

      const result = await createService().linkIntroVideo(
        mediaItemId,
        creatorId
      );

      expect(result.introVideoMediaItemId).toBe(mediaItemId);
      // The old intro stored a URL to the full master, which the CDN never
      // serves (Codex-aexid). Nothing writes one now.
      expect((await storedRow()).introVideoUrl).toBeNull();
    });

    it('refuses audio, an unfinished video and another user’s video', async () => {
      const audio = await seedMedia({ mediaType: 'audio', status: 'ready' });
      const uploading = await seedMedia({ status: 'uploading' });
      const theirs = await seedMedia({ status: 'ready' });
      const [someoneElse] = await seedTestUsers(db, 1);
      const service = createService();

      await expect(
        service.linkIntroVideo(audio.mediaItemId, audio.creatorId)
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
      await expect(
        service.linkIntroVideo(uploading.mediaItemId, uploading.creatorId)
      ).rejects.toMatchObject({ code: 'BUSINESS_LOGIC_ERROR' });
      // Not FORBIDDEN: a refusal that differs from "no such media" would say
      // that someone else's media exists.
      await expect(
        service.linkIntroVideo(theirs.mediaItemId, someoneElse)
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(
        service.linkIntroVideo(crypto.randomUUID(), someoneElse)
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });

    // Codex-6sbn1: a media delete holds the row FOR UPDATE while it checks
    // the item's uses. A link that starts meanwhile must wait on its locking
    // read and find the item deleted. A plain read would pass, and the
    // foreign key check would wait and then succeed on the soft-deleted row.
    it('a link that starts while a media delete holds the row waits on its locking read, then refuses', async () => {
      const { creatorId, mediaItemId } = await seedMedia({ status: 'ready' });
      let release = () => {};
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      let holding = (_pid: number) => {};
      const held = new Promise<number>((resolve) => {
        holding = resolve;
      });
      const deleting = db.transaction(async (tx) => {
        await tx
          .select({ id: schema.mediaItems.id })
          .from(schema.mediaItems)
          .where(eq(schema.mediaItems.id, mediaItemId))
          .for('update');
        const pid = await tx.execute(sql`SELECT pg_backend_pid() AS pid`);
        holding(Number((pid.rows[0] as { pid: number }).pid));
        await released;
        await tx
          .update(schema.mediaItems)
          .set({ deletedAt: new Date() })
          .where(eq(schema.mediaItems.id, mediaItemId));
      });
      const deleter = await held;

      const linking = createService().linkIntroVideo(mediaItemId, creatorId);
      // Release only once the link is blocked BY the delete (a probe, not a
      // timer): a wait for a pool connection is not a lock wait.
      let settled = false;
      linking.then(
        () => {
          settled = true;
        },
        () => {
          settled = true;
        }
      );
      let early = 'neither after 10 s';
      for (let i = 0; i < 400 && early === 'neither after 10 s'; i++) {
        const blocked = await db.execute(sql`
          SELECT count(*)::int AS n FROM pg_stat_activity
           WHERE ${deleter} = ANY(pg_blocking_pids(pid))`);
        if (settled) early = 'finished';
        else if (Number((blocked.rows[0] as { n: number }).n) > 0)
          early = 'waiting';
        else await new Promise((resolve) => setTimeout(resolve, 25));
      }
      release();
      await deleting;

      expect(early).toBe('waiting');
      await expect(linking).rejects.toMatchObject({ code: 'NOT_FOUND' });
      const [row] = await db
        .select({ id: schema.brandingSettings.introVideoMediaItemId })
        .from(schema.brandingSettings)
        .where(eq(schema.brandingSettings.organizationId, organizationId));
      expect(row?.id ?? null).toBeNull();
    });
  });

  describe('unlinkIntroVideo()', () => {
    it('takes the film off the landing and leaves the media item in the library', async () => {
      const mockR2 = createMockR2();
      const service = createService(mockR2);
      const [creatorId] = await seedTestUsers(db, 1);
      const media = takeFirst(
        await db
          .insert(schema.mediaItems)
          .values(createTestMediaItemInput(creatorId, { status: 'ready' }))
          .returning()
      );
      await service.linkIntroVideo(media.id, creatorId);

      const result = await service.unlinkIntroVideo();

      expect(result.introVideoMediaItemId).toBeNull();
      const kept = takeFirst(
        await db
          .select()
          .from(schema.mediaItems)
          .where(eq(schema.mediaItems.id, media.id))
      );
      // The old remove soft-deleted the media and its files: a film picked
      // from the library may be used by content too.
      expect(kept.deletedAt).toBeNull();
      expect(mockR2.list).not.toHaveBeenCalled();
      expect(mockR2.delete).not.toHaveBeenCalled();
    });

    it('is a no-op when no intro film is linked', async () => {
      const result = await createService().unlinkIntroVideo();
      expect(result.introVideoMediaItemId).toBeNull();
    });
  });
});
