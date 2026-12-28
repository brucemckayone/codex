import type { R2Service } from '@codex/cloudflare-clients';
import type { Database } from '@codex/database';
import {
  agreementProposals,
  courseSubscriptions,
  creatorOrganizationAgreements,
  organizationMemberships,
  organizationOwnershipOffers,
  sessions,
  subscriptions,
  users,
} from '@codex/database/schema';
import type { ImageProcessingResult } from '@codex/image-processing';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AccountHasContentError,
  AccountHasRenewingPlansError,
  AccountOwnsOrganizationError,
  UserNotFoundError,
  UsernameTakenError,
} from '../errors';
import { IdentityService } from '../services/identity-service';

/**
 * Creates a File object with proper ArrayBuffer content for testing
 */
function createTestImageFile(mimeType: string, filename: string): File {
  // JPEG signature
  const jpegBuffer = new Uint8Array([0xff, 0xd8, 0xff]).buffer;
  return new File([jpegBuffer], filename, { type: mimeType });
}

// Mock dependencies
const mockDb = {
  query: {
    users: {
      findFirst: vi.fn(),
    },
    organizationMemberships: {
      findFirst: vi.fn(),
    },
  },
  update: vi.fn(),
  insert: vi.fn(),
  select: vi.fn(),
  // Runs the callback against the same mock: the writes inside are asserted
  // through `update` like any other.
  transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(mockDb)),
} as unknown as Database;

// Mock returning function for the update chain
const mockReturning = vi.fn();

// Mock R2Service
const mockR2Service = {
  put: vi.fn().mockResolvedValue(undefined),
  delete: vi.fn().mockResolvedValue(undefined),
} as unknown as R2Service;

// Mock ImageProcessingService - use a factory that creates instances with mock methods
const mockProcessUserAvatar = vi.fn();
const mockDeleteDroppedAvatar = vi.fn();

vi.mock('@codex/image-processing', () => ({
  ImageProcessingService: class {
    processUserAvatar = mockProcessUserAvatar;
    deleteDroppedAvatar = mockDeleteDroppedAvatar;
    avatarCachePrefix = (userId: string) =>
      `cdn-test.revelations.studio/avatars/${userId}`;
  },
  // Preserve other exports
  extractMimeType: (mimeType: string) => mimeType,
  MAX_IMAGE_SIZE_BYTES: 10 * 1024 * 1024,
  SUPPORTED_MIME_TYPES: [
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/svg+xml',
  ],
  validateImageSignature: vi.fn(() => true),
  validateImageUpload: vi.fn(),
  ImageUploadError: class extends Error {},
  InvalidImageError: class extends Error {},
}));

describe('IdentityService', () => {
  let service: IdentityService;
  const mockUpdateSet = vi.fn();
  const mockUpdateWhere = vi.fn();

  beforeEach(() => {
    // Clear specific mocks
    (mockDb.query.users.findFirst as ReturnType<typeof vi.fn>).mockClear();
    (
      mockDb.query.organizationMemberships.findFirst as ReturnType<typeof vi.fn>
    ).mockClear();
    (mockDb.update as ReturnType<typeof vi.fn>).mockClear();
    (mockDb.insert as ReturnType<typeof vi.fn>).mockClear();
    mockUpdateSet.mockClear();
    mockUpdateWhere.mockClear();
    mockReturning.mockClear();
    mockProcessUserAvatar.mockClear();
    mockDeleteDroppedAvatar.mockClear();

    // Setup DB update mock chain
    (mockDb.update as ReturnType<typeof vi.fn>).mockReturnValue({
      set: mockUpdateSet,
    });
    mockUpdateSet.mockReturnValue({
      where: mockUpdateWhere,
    });
    mockUpdateWhere.mockReturnValue({
      returning: mockReturning,
    });
    mockReturning.mockResolvedValue([{ id: 'user-123' }]); // Default

    service = new IdentityService({
      db: mockDb,
      environment: 'test',
      r2Service: mockR2Service,
      r2PublicUrlBase: 'https://cdn-test.revelations.studio',
    });
  });

  // Codex-kk9nv.10: `image` is the upload if there is one, else the sign-in
  // provider's picture. Only an upload can be removed, so the profile says
  // which it is.
  describe('getProfile — hasCustomAvatar', () => {
    const row = {
      id: 'user-123',
      name: 'Ada',
      email: 'ada@example.test',
      emailVerified: true,
      username: null,
      bio: null,
      socialLinks: null,
    };
    const PROVIDER = 'https://lh3.googleusercontent.com/a/photo';
    const UPLOAD =
      'https://cdn-test.revelations.studio/avatars/user-123/300x300-ab12cd34/lg.webp';

    it.each([
      ['an upload', { avatarUrl: UPLOAD, image: PROVIDER }, UPLOAD, true],
      [
        "only the provider's picture",
        { avatarUrl: null, image: PROVIDER },
        PROVIDER,
        false,
      ],
      ['no picture', { avatarUrl: null, image: null }, null, false],
    ])('with %s', async (_case, pictures, image, hasCustomAvatar) => {
      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValueOnce({ ...row, ...pictures });

      await expect(service.getProfile('user-123')).resolves.toMatchObject({
        image,
        hasCustomAvatar,
      });
    });
  });

  describe('uploadAvatar', () => {
    const userId = 'user-123';
    const file = createTestImageFile('image/jpeg', 'avatar.jpg');
    const mockUploadResult: ImageProcessingResult = {
      url: `https://cdn-test.revelations.studio/avatars/${userId}/lg.webp`,
      size: 1024,
      mimeType: 'image/webp',
    };

    it('should upload avatar and update user record successfully', async () => {
      // Mock user check
      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue({ id: userId });

      // Mock image processing
      mockProcessUserAvatar.mockResolvedValue(mockUploadResult);

      const result = await service.uploadAvatar(userId, file);

      // Verify user existence check
      expect(mockDb.query.users.findFirst).toHaveBeenCalledWith({
        where: expect.anything(), // Complex eq argument matcher
      });

      // Verify image processing delegated to ImageProcessingService
      expect(mockProcessUserAvatar).toHaveBeenCalledWith(userId, file);

      // DB update now handled inside ImageProcessingService, not here
      expect(mockDb.update).not.toHaveBeenCalled();

      expect(result).toEqual(mockUploadResult);
    });

    it('should throw UserNotFoundError if user does not exist', async () => {
      // Mock user not found
      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue(undefined);

      await expect(service.uploadAvatar(userId, file)).rejects.toThrow(
        UserNotFoundError
      );

      expect(mockProcessUserAvatar).not.toHaveBeenCalled();
      expect(mockDb.update).not.toHaveBeenCalled();
    });
  });

  describe('updateProfile', () => {
    const userId = 'user-123';

    it('should update displayName (name field)', async () => {
      const existingUser = {
        id: userId,
        name: 'Old Name',
        email: 'user@example.com',
        emailVerified: true,
        image: null,
      };

      // Mock existing user
      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue(existingUser);

      // Mock update result
      const updatedUser = {
        ...existingUser,
        name: 'New Display Name',
      };
      mockReturning.mockResolvedValue([updatedUser]);

      const result = await service.updateProfile(userId, {
        displayName: 'New Display Name',
      });

      // Verify user was fetched
      expect(mockDb.query.users.findFirst).toHaveBeenCalled();

      // Verify update was called with correct data (name maps to displayName)
      expect(mockUpdateSet).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'New Display Name' })
      );

      // Verify result (use objectContaining for resilience against new fields)
      expect(result).toEqual(
        expect.objectContaining({
          id: userId,
          name: 'New Display Name',
          email: 'user@example.com',
          emailVerified: true,
          image: null,
        })
      );
    });

    it('should update email and set emailVerified to false', async () => {
      const existingUser = {
        id: userId,
        name: 'Test User',
        email: 'old@example.com',
        emailVerified: true,
        image: null,
      };

      // Mock existing user
      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue(existingUser);

      // Mock update result
      const updatedUser = {
        ...existingUser,
        email: 'new@example.com',
        emailVerified: false,
      };
      mockReturning.mockResolvedValue([updatedUser]);

      const result = await service.updateProfile(userId, {
        email: 'new@example.com',
      });

      // Verify update was called with new email and emailVerified set to false
      expect(mockUpdateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'new@example.com',
          emailVerified: false,
        })
      );

      // Verify result
      expect(result).toEqual(
        expect.objectContaining({
          id: userId,
          name: 'Test User',
          email: 'new@example.com',
          emailVerified: false,
          image: null,
        })
      );
    });

    it('should update both displayName and email together', async () => {
      const existingUser = {
        id: userId,
        name: 'Old Name',
        email: 'old@example.com',
        emailVerified: true,
        image: null,
      };

      // Mock existing user
      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue(existingUser);

      // Mock update result
      const updatedUser = {
        ...existingUser,
        name: 'New Name',
        email: 'new@example.com',
        emailVerified: false,
      };
      mockReturning.mockResolvedValue([updatedUser]);

      const result = await service.updateProfile(userId, {
        displayName: 'New Name',
        email: 'new@example.com',
      });

      // Verify update was called with both fields
      expect(mockUpdateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'New Name',
          email: 'new@example.com',
          emailVerified: false,
        })
      );

      // Verify result
      expect(result).toEqual(
        expect.objectContaining({
          id: userId,
          name: 'New Name',
          email: 'new@example.com',
          emailVerified: false,
          image: null,
        })
      );
    });

    it('should not set emailVerified to false if email is unchanged', async () => {
      const existingUser = {
        id: userId,
        name: 'Test User',
        email: 'same@example.com',
        emailVerified: true,
        image: null,
      };

      // Mock existing user
      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue(existingUser);

      // Mock update result - emailVerified should remain true
      const updatedUser = {
        ...existingUser,
        name: 'Updated Name',
      };
      mockReturning.mockResolvedValue([updatedUser]);

      await service.updateProfile(userId, {
        displayName: 'Updated Name',
        email: 'same@example.com', // Same email
      });

      // Verify update was called with only name, not email
      expect(mockUpdateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Updated Name',
        })
      );

      // emailVerified should not be in the update set
      const updateCallArg = mockUpdateSet.mock.calls[0][0];
      expect(updateCallArg).not.toHaveProperty('email');
      expect(updateCallArg).not.toHaveProperty('emailVerified');
    });

    it('should throw UserNotFoundError if user does not exist', async () => {
      // Mock user not found
      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue(undefined);

      await expect(
        service.updateProfile(userId, { displayName: 'New Name' })
      ).rejects.toThrow(UserNotFoundError);

      // Update should not be called
      expect(mockDb.update).not.toHaveBeenCalled();
    });

    it('should handle empty update object', async () => {
      const existingUser = {
        id: userId,
        name: 'Test User',
        email: 'user@example.com',
        emailVerified: true,
        image: null,
      };

      // Mock existing user
      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue(existingUser);

      // Mock update result - no changes
      mockReturning.mockResolvedValue([existingUser]);

      const result = await service.updateProfile(userId, {});

      // Verify update was called with empty object (no-op update)
      expect(mockUpdateSet).toHaveBeenCalledWith({});

      // Verify result unchanged
      expect(result).toEqual(
        expect.objectContaining({
          id: userId,
          name: 'Test User',
          email: 'user@example.com',
          emailVerified: true,
          image: null,
        })
      );
    });

    it('should update username', async () => {
      const existingUser = {
        id: userId,
        name: 'Test User',
        email: 'user@example.com',
        emailVerified: true,
        image: null,
        username: null,
        bio: null,
        socialLinks: null,
        deletedAt: null,
      };

      // Track the call count to differentiate the initial user fetch from the uniqueness check
      let callCount = 0;
      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockImplementation(() => {
        callCount++;
        // First call: fetch existing user
        if (callCount === 1) {
          return Promise.resolve(existingUser);
        }
        // Second call: uniqueness check - no conflict
        return Promise.resolve(null);
      });

      const updatedUser = {
        ...existingUser,
        username: 'testuser',
      };
      mockReturning.mockResolvedValue([updatedUser]);

      const result = await service.updateProfile(userId, {
        username: 'testuser',
      });

      expect(mockUpdateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          username: 'testuser',
        })
      );
      expect(result).toEqual(
        expect.objectContaining({
          id: userId,
          username: 'testuser',
        })
      );
    });

    it('should throw UsernameTakenError if username is taken', async () => {
      const existingUser = {
        id: userId,
        name: 'Test User',
        email: 'user@example.com',
        emailVerified: true,
        image: null,
        username: null,
        bio: null,
        socialLinks: null,
        deletedAt: null,
      };

      const otherUser = {
        id: 'other-user-id',
        name: 'Other User',
        email: 'other@example.com',
        emailVerified: true,
        image: null,
        username: 'takenusername',
        bio: null,
        socialLinks: null,
        deletedAt: null,
      };

      // Track the call count to differentiate the initial user fetch from the uniqueness check
      let callCount = 0;
      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockImplementation(() => {
        callCount++;
        // First call: fetch existing user
        if (callCount === 1) {
          return Promise.resolve(existingUser);
        }
        // Second call: uniqueness check returns another user with the username
        return Promise.resolve(otherUser);
      });

      await expect(
        service.updateProfile(userId, { username: 'takenusername' })
      ).rejects.toThrow(UsernameTakenError);
    });

    it('should clear username by setting to null', async () => {
      const existingUser = {
        id: userId,
        name: 'Test User',
        email: 'user@example.com',
        emailVerified: true,
        image: null,
        username: 'oldusername',
        bio: null,
        socialLinks: null,
        deletedAt: null,
      };

      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue(existingUser);

      const updatedUser = {
        ...existingUser,
        username: null,
      };
      mockReturning.mockResolvedValue([updatedUser]);

      const result = await service.updateProfile(userId, {
        username: null,
      });

      expect(mockUpdateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          username: null,
        })
      );
      expect(result).toEqual(
        expect.objectContaining({
          username: null,
        })
      );
    });

    it('should allow username reuse after soft-delete', async () => {
      const existingUser = {
        id: userId,
        name: 'Test User',
        email: 'user@example.com',
        emailVerified: true,
        image: null,
        username: null,
        bio: null,
        socialLinks: null,
        deletedAt: null,
      };

      // Track the call count to differentiate calls
      let callCount = 0;
      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockImplementation(() => {
        callCount++;
        // First call: fetch existing user
        if (callCount === 1) {
          return Promise.resolve(existingUser);
        }
        // Second call: uniqueness check returns null
        // (simulating that the DB filtered out soft-deleted users with isNull(deletedAt))
        return Promise.resolve(null);
      });

      const updatedUser = {
        ...existingUser,
        username: 'reusableusername',
      };
      mockReturning.mockResolvedValue([updatedUser]);

      const result = await service.updateProfile(userId, {
        username: 'reusableusername',
      });

      // Should succeed - username can be reused from soft-deleted user
      expect(mockUpdateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          username: 'reusableusername',
        })
      );
      expect(result).toEqual(
        expect.objectContaining({
          id: userId,
          username: 'reusableusername',
        })
      );
    });

    it('should update bio', async () => {
      const existingUser = {
        id: userId,
        name: 'Test User',
        email: 'user@example.com',
        emailVerified: true,
        image: null,
        username: null,
        bio: null,
        socialLinks: null,
        deletedAt: null,
      };

      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue(existingUser);

      const updatedUser = {
        ...existingUser,
        bio: 'This is my bio',
      };
      mockReturning.mockResolvedValue([updatedUser]);

      const result = await service.updateProfile(userId, {
        bio: 'This is my bio',
      });

      expect(mockUpdateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          bio: 'This is my bio',
        })
      );
      expect(result).toEqual(
        expect.objectContaining({
          bio: 'This is my bio',
        })
      );
    });

    it('should update socialLinks', async () => {
      const existingUser = {
        id: userId,
        name: 'Test User',
        email: 'user@example.com',
        emailVerified: true,
        image: null,
        username: null,
        bio: null,
        socialLinks: null,
        deletedAt: null,
      };

      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockResolvedValue(existingUser);

      const socialLinksInput = {
        website: 'https://example.com',
        twitter: 'https://twitter.com/testuser',
      };

      const updatedUser = {
        ...existingUser,
        socialLinks: socialLinksInput,
      };
      mockReturning.mockResolvedValue([updatedUser]);

      const result = await service.updateProfile(userId, {
        socialLinks: socialLinksInput,
      });

      expect(mockUpdateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          socialLinks: socialLinksInput,
        })
      );
      expect(result).toEqual(
        expect.objectContaining({
          socialLinks: socialLinksInput,
        })
      );
    });

    it('should update all new fields together', async () => {
      const existingUser = {
        id: userId,
        name: 'Test User',
        email: 'user@example.com',
        emailVerified: true,
        image: null,
        username: null,
        bio: null,
        socialLinks: null,
        deletedAt: null,
      };

      // Track the call count to differentiate the initial user fetch from the uniqueness check
      let callCount = 0;
      (
        mockDb.query.users.findFirst as ReturnType<typeof vi.fn>
      ).mockImplementation(() => {
        callCount++;
        // First call: fetch existing user
        if (callCount === 1) {
          return Promise.resolve(existingUser);
        }
        // Second call: uniqueness check - no conflict
        return Promise.resolve(null);
      });

      const socialLinksInput = {
        website: 'https://example.com',
        twitter: 'https://twitter.com/testuser',
      };

      const updatedUser = {
        ...existingUser,
        username: 'testuser',
        bio: 'Creator of things',
        socialLinks: socialLinksInput,
      };
      mockReturning.mockResolvedValue([updatedUser]);

      const result = await service.updateProfile(userId, {
        username: 'testuser',
        bio: 'Creator of things',
        socialLinks: socialLinksInput,
      });

      expect(mockUpdateSet).toHaveBeenCalledWith(
        expect.objectContaining({
          username: 'testuser',
          bio: 'Creator of things',
          socialLinks: socialLinksInput,
        })
      );
      expect(result).toEqual(
        expect.objectContaining({
          username: 'testuser',
          bio: 'Creator of things',
          socialLinks: socialLinksInput,
        })
      );
    });
  });

  describe('getMyMembership', () => {
    const orgId = 'org-123';
    const userId = 'user-123';

    it('should return membership when user is a member', async () => {
      const membership = {
        role: 'admin',
        status: 'active',
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
      };

      (
        mockDb.query.organizationMemberships.findFirst as ReturnType<
          typeof vi.fn
        >
      ).mockResolvedValue(membership);

      const result = await service.getMyMembership(orgId, userId);

      expect(result).toEqual({
        role: 'admin',
        status: 'active',
        joinedAt: '2024-01-01T00:00:00.000Z',
      });
    });

    it('should return nulls when user is not a member', async () => {
      (
        mockDb.query.organizationMemberships.findFirst as ReturnType<
          typeof vi.fn
        >
      ).mockResolvedValue(null);

      const result = await service.getMyMembership(orgId, userId);

      expect(result).toEqual({
        role: null,
        status: null,
        joinedAt: null,
      });
    });

    it('should handle database errors gracefully', async () => {
      (
        mockDb.query.organizationMemberships.findFirst as ReturnType<
          typeof vi.fn
        >
      ).mockRejectedValue(new Error('Database connection failed'));

      // handleError wraps unknown errors, so we expect the wrapped message
      await expect(service.getMyMembership(orgId, userId)).rejects.toThrow(
        /unexpected error/i
      );
    });
  });

  describe.skip('getNotificationPreferences', () => {
    const userId = 'user-123';

    it('should insert default preferences on first access', async () => {
      const defaultPrefs = {
        userId,
        emailMarketing: true,
        emailTransactional: true,
        emailDigest: true,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-01T00:00:00.000Z'),
      };

      // Mock the entire insert chain inline for this test
      const mockReturning = vi.fn().mockResolvedValue([defaultPrefs]);
      const mockOnConflict = vi
        .fn()
        .mockReturnValue({ returning: mockReturning });
      const mockValues = vi
        .fn()
        .mockReturnValue({ onConflictDoUpdate: mockOnConflict });

      // Directly mock db.insert (same pattern as db.update in lines 80-90)
      (mockDb.insert as ReturnType<typeof vi.fn>).mockReturnValue(mockValues);

      const result = await service.getNotificationPreferences(userId);

      expect(result).toEqual({
        emailMarketing: true,
        emailTransactional: true,
        emailDigest: true,
        createdAt: defaultPrefs.createdAt,
        updatedAt: defaultPrefs.updatedAt,
      });
    });

    it('should return existing preferences if already set', async () => {
      const existingPrefs = {
        userId,
        emailMarketing: false,
        emailTransactional: true,
        emailDigest: false,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-15T00:00:00.000Z'),
      };

      // Mock the entire insert chain inline for this test
      const mockReturning = vi.fn().mockResolvedValue([existingPrefs]);
      const mockOnConflict = vi
        .fn()
        .mockReturnValue({ returning: mockReturning });
      const mockValues = vi
        .fn()
        .mockReturnValue({ onConflictDoUpdate: mockOnConflict });

      // Directly mock db.insert (same pattern as db.update in lines 80-90)
      (mockDb.insert as ReturnType<typeof vi.fn>).mockReturnValue(mockValues);

      const result = await service.getNotificationPreferences(userId);

      expect(result).toEqual({
        emailMarketing: false,
        emailTransactional: true,
        emailDigest: false,
        createdAt: existingPrefs.createdAt,
        updatedAt: existingPrefs.updatedAt,
      });
    });
  });

  describe.skip('updateNotificationPreferences', () => {
    const userId = 'user-123';

    it('should insert with values if not exists', async () => {
      const updatedPrefs = {
        userId,
        emailMarketing: false,
        emailTransactional: true,
        emailDigest: true,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-15T00:00:00.000Z'),
      };

      // Mock the entire insert chain inline for this test
      const mockReturning = vi.fn().mockResolvedValue([updatedPrefs]);
      const mockOnConflict = vi
        .fn()
        .mockReturnValue({ returning: mockReturning });
      const mockValues = vi
        .fn()
        .mockReturnValue({ onConflictDoUpdate: mockOnConflict });

      // Directly mock db.insert (same pattern as db.update in lines 80-90)
      (mockDb.insert as ReturnType<typeof vi.fn>).mockReturnValue(mockValues);

      const result = await service.updateNotificationPreferences(userId, {
        emailMarketing: false,
      });

      expect(result).toEqual({
        emailMarketing: false,
        emailTransactional: true,
        emailDigest: true,
        createdAt: updatedPrefs.createdAt,
        updatedAt: updatedPrefs.updatedAt,
      });
    });

    it('should update existing preferences', async () => {
      const updatedPrefs = {
        userId,
        emailMarketing: false,
        emailTransactional: false,
        emailDigest: false,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-15T00:00:00.000Z'),
      };

      // Mock the entire insert chain inline for this test
      const mockReturning = vi.fn().mockResolvedValue([updatedPrefs]);
      const mockOnConflict = vi
        .fn()
        .mockReturnValue({ returning: mockReturning });
      const mockValues = vi
        .fn()
        .mockReturnValue({ onConflictDoUpdate: mockOnConflict });

      // Directly mock db.insert (same pattern as db.update in lines 80-90)
      (mockDb.insert as ReturnType<typeof vi.fn>).mockReturnValue(mockValues);

      const result = await service.updateNotificationPreferences(userId, {
        emailMarketing: false,
        emailTransactional: false,
        emailDigest: false,
      });

      expect(result.emailMarketing).toBe(false);
      expect(result.emailTransactional).toBe(false);
      expect(result.emailDigest).toBe(false);
    });

    it('should update individual fields independently', async () => {
      const updatedPrefs = {
        userId,
        emailMarketing: true,
        emailTransactional: true,
        emailDigest: true,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-15T00:00:00.000Z'),
      };

      // Mock the entire insert chain inline for this test
      const mockReturning = vi.fn().mockResolvedValue([updatedPrefs]);
      const mockOnConflict = vi
        .fn()
        .mockReturnValue({ returning: mockReturning });
      const mockValues = vi
        .fn()
        .mockReturnValue({ onConflictDoUpdate: mockOnConflict });

      // Directly mock db.insert (same pattern as db.update in lines 80-90)
      (mockDb.insert as ReturnType<typeof vi.fn>).mockReturnValue(mockValues);

      // Update only emailMarketing
      const result = await service.updateNotificationPreferences(userId, {
        emailMarketing: false,
      });

      expect(result.emailMarketing).toBe(false);
      expect(result.emailTransactional).toBe(true); // Unchanged
      expect(result.emailDigest).toBe(true); // Unchanged
    });
  });

  describe('deleteAccount (Codex-eb00a.11)', () => {
    const userId = 'user-123';
    // FOUR select shapes are used, and the last two forced this mock to
    // dispatch on the TABLE rather than on the chain shape:
    //   org check:      select().from().innerJoin().where()  → rows
    //   content check:  select().from().where().limit()      → rows
    //   session tokens: select().from(sessions).where()      → rows   (Codex-na929)
    //   row locks:      select().from(table).where().for()   → rows   (Codex-kk9nv.14, .8)
    //                   on users, then proposals, offers and memberships
    // The content check and the token query are both `.from().where()`, so a
    // single `where` mock cannot serve both: the content check needs it to
    // return `{ limit }` while the token query awaits it directly. Keying on
    // the table is what Drizzle actually does and keeps each shape honest.
    const mockOwnedOrgsWhere = vi.fn();
    const mockExistsLimit = vi.fn();
    const mockSessionsWhere = vi.fn();
    const mockUserFor = vi.fn();
    // The locks on the user's open proposals and offers, every membership
    // row and their active agreements, taken in that order before any write
    // (Codex-kk9nv.8).
    const mockMembershipLock = vi.fn();
    const mockProposalLock = vi.fn();
    const mockOfferLock = vi.fn();
    const mockAgreementLock = vi.fn();
    // The plans they hold, a space's and a portal's: joined, then in an order.
    const mockMemberships = vi.fn();
    const mockPortalPlans = vi.fn();
    const plansRead = (rows: ReturnType<typeof vi.fn>) => {
      const joined = {
        innerJoin: () => joined,
        leftJoin: () => joined,
        where: () => ({ orderBy: rows }),
      };
      return joined;
    };
    const mockInnerJoin = vi.fn(() => ({ where: mockOwnedOrgsWhere }));
    const mockExistsWhere = vi.fn(() => ({ limit: mockExistsLimit }));
    // Dispatch by OBJECT IDENTITY against the imported table, not by sniffing a
    // Drizzle internal — the schema module is not mocked here, so the service
    // and this test hold the same reference.
    // Several rows of one table are locked in id order (Codex-kk9nv.8).
    const lockedInIdOrder = (lock: ReturnType<typeof vi.fn>) => () => ({
      orderBy: () => ({ for: lock }),
    });
    const SELECT_BY_TABLE = new Map<unknown, unknown>([
      [subscriptions, plansRead(mockMemberships)],
      [courseSubscriptions, plansRead(mockPortalPlans)],
      [sessions, { where: mockSessionsWhere }],
      [users, { where: () => ({ for: mockUserFor }) }],
      [agreementProposals, { where: lockedInIdOrder(mockProposalLock) }],
      [organizationOwnershipOffers, { where: lockedInIdOrder(mockOfferLock) }],
      [
        creatorOrganizationAgreements,
        { where: lockedInIdOrder(mockAgreementLock) },
      ],
      [
        organizationMemberships,
        {
          innerJoin: mockInnerJoin,
          where: lockedInIdOrder(mockMembershipLock),
        },
      ],
    ]);
    const mockSelectFrom = vi.fn(
      (table: unknown) =>
        SELECT_BY_TABLE.get(table) ?? {
          innerJoin: mockInnerJoin,
          where: mockExistsWhere,
        }
    );

    beforeEach(() => {
      (mockDb.select as ReturnType<typeof vi.fn>).mockReturnValue({
        from: mockSelectFrom,
      });
      mockSelectFrom.mockClear();
      (mockDb.transaction as ReturnType<typeof vi.fn>).mockClear();
      mockInnerJoin.mockClear();
      mockOwnedOrgsWhere.mockClear();
      mockExistsWhere.mockClear();
      mockExistsLimit.mockClear();
      mockSessionsWhere.mockClear();
      mockUserFor.mockClear();
      mockMembershipLock.mockReset().mockResolvedValue([]);
      mockProposalLock.mockReset().mockResolvedValue([]);
      mockOfferLock.mockReset().mockResolvedValue([]);
      mockAgreementLock.mockReset().mockResolvedValue([]);
      mockMemberships.mockReset().mockResolvedValue([]);
      mockPortalPlans.mockReset().mockResolvedValue([]);
      // Defaults: owns no organizations, has no content/uploads, no plan, one
      // session, no avatar.
      mockOwnedOrgsWhere.mockResolvedValue([]);
      mockExistsLimit.mockResolvedValue([]);
      mockSessionsWhere.mockResolvedValue([{ token: 'tok-current' }]);
      mockUserFor.mockResolvedValue([{ avatarUrl: null }]);
    });

    it('soft-deletes and scrubs PII when the user owns no organizations', async () => {
      mockReturning.mockResolvedValue([{ id: userId }]);

      await service.deleteAccount(userId);

      // The account first; then its agreements (see the test below).
      expect(
        (mockDb.update as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
      ).toBe(users);
      const setArg = mockUpdateSet.mock.calls[0][0] as Record<string, unknown>;
      expect(setArg.deletedAt).toBeInstanceOf(Date);
      // Per-user tombstone keeps the globally-unique email column collision-free
      // across deletions and frees the real address for re-registration.
      expect(setArg.email).toBe(`deleted-${userId}@deleted.invalid`);
      expect(setArg.name).toBe('Deleted User');
      expect(setArg.username).toBeNull();
      expect(setArg.bio).toBeNull();
      expect(setArg.avatarUrl).toBeNull();
      expect(setArg.image).toBeNull();
      expect(setArg.socialLinks).toBeNull();
    });

    it('returns every session token, not just the current one (Codex-na929)', async () => {
      // The hole this closes: a session still in AUTH_SESSION_KV never reaches
      // the DB, so it never reaches the `deletedAt` gate — the other devices
      // stayed authenticated until KV reaped each entry on its own TTL.
      mockReturning.mockResolvedValue([{ id: userId }]);
      mockSessionsWhere.mockResolvedValue([
        { token: 'tok-laptop' },
        { token: 'tok-phone' },
        { token: 'tok-tablet' },
      ]);

      const tokens = await service.deleteAccount(userId);

      expect(tokens).toEqual(['tok-laptop', 'tok-phone', 'tok-tablet']);
      // Read AFTER the tombstone UPDATE, so a session created mid-flight is
      // still caught rather than missed.
      expect(mockDb.update).toHaveBeenCalled();
      expect(mockSessionsWhere).toHaveBeenCalledTimes(1);
    });

    // Owner decision AGR-09, "End them like a removal" (Codex-2hxff.18).
    it("ends the creator's agreements and withdraws their open proposals in every organisation, in the same transaction", async () => {
      mockReturning.mockResolvedValue([{ id: userId }]);

      await service.deleteAccount(userId);

      expect(mockDb.transaction).toHaveBeenCalledTimes(1);
      expect(
        (mockDb.update as ReturnType<typeof vi.fn>).mock.calls.map(
          (call) => call[0]
        )
      ).toEqual([
        users,
        agreementProposals,
        creatorOrganizationAgreements,
        organizationMemberships,
        organizationOwnershipOffers,
      ]);
      const [, proposalSet, agreementSet] = mockUpdateSet.mock.calls.map(
        (call) => call[0] as Record<string, unknown>
      );
      expect(proposalSet?.status).toBe('withdrawn');
      expect(agreementSet).toMatchObject({
        status: 'terminated',
        terminatedByUserId: null,
        terminationReason: 'The creator deleted their account',
      });
      // All three at one moment: the account's deletion time.
      expect(agreementSet?.terminatedAt).toEqual(
        (mockUpdateSet.mock.calls[0]?.[0] as { deletedAt: Date }).deletedAt
      );
    });

    // Owner: "Both" (Codex-kk9nv.8). A deleted account belongs to no org, so
    // every member list drops it, not only the creators list.
    it("ends the user's live memberships in every org, at the deletion time", async () => {
      mockReturning.mockResolvedValue([{ id: userId }]);

      await service.deleteAccount(userId);

      const tables = (mockDb.update as ReturnType<typeof vi.fn>).mock.calls.map(
        (call) => call[0]
      );
      const at = tables.indexOf(organizationMemberships);
      expect(at).toBeGreaterThan(-1);
      const deletedAt = (
        mockUpdateSet.mock.calls[0]?.[0] as { deletedAt: Date }
      ).deletedAt;
      expect(mockUpdateSet.mock.calls[at]?.[0]).toEqual({
        status: 'inactive',
        updatedAt: deletedAt,
      });
      const { sql, params } = new PgDialect().sqlToQuery(
        mockUpdateWhere.mock.calls[at]?.[0] as SQL
      );
      expect(sql).toBe(
        '("organization_memberships"."user_id" = $1 and "organization_memberships"."status" in ($2, $3) and "organization_memberships"."role" <> $4)'
      );
      // Only live rows: an ended membership keeps the status it ended with.
      // Never an owner's, even if a transfer made the user one after the
      // owner check: the org must keep an active owner.
      expect(params).toEqual([userId, 'active', 'invited', 'owner']);
    });

    // The owner check runs before the transaction; a transfer to this user,
    // or an org they create, can commit in between. Asked again once the
    // scrub holds the user's row exclusively: whatever made them an owner
    // inserted a row naming them, so it has committed by then (Codex-kk9nv.8).
    it('refuses after the scrub when the user became an owner after the first check', async () => {
      mockReturning.mockResolvedValue([{ id: userId }]);
      mockOwnedOrgsWhere
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ name: 'Studio Alpha' }]);
      const update = mockDb.update as ReturnType<typeof vi.fn>;

      await expect(service.deleteAccount(userId)).rejects.toThrow(
        AccountOwnsOrganizationError
      );

      // Asked AFTER the scrub, or it could miss a row still being inserted.
      const [scrubbedAt] = update.mock.invocationCallOrder;
      const secondAskAt = mockOwnedOrgsWhere.mock.invocationCallOrder[1];
      expect(update.mock.calls[0]?.[0]).toBe(users);
      expect(scrubbedAt).toBeLessThan(secondAskAt ?? 0);
      // And refused there: nothing past the scrub was written, and the throw
      // rolls the scrub back.
      expect(update).toHaveBeenCalledTimes(1);
    });

    // Every path that locks a member's rows takes a proposal, then an
    // ownership offer, then the membership, then the creator's agreements.
    // Taken in another order, two transactions wait on each other and
    // Postgres aborts one.
    it('takes its locks in the order every member path takes them, before any write', async () => {
      mockReturning.mockResolvedValue([{ id: userId }]);

      await service.deleteAccount(userId);

      // NO KEY UPDATE on the user: a foreign-key check from a transfer or an
      // agreement under way passes it, so that transaction commits instead of
      // waiting on this one.
      expect(mockUserFor).toHaveBeenCalledWith('no key update');
      expect(mockProposalLock).toHaveBeenCalledWith('update');
      expect(mockOfferLock).toHaveBeenCalledWith('update');
      expect(mockMembershipLock).toHaveBeenCalledWith('update');
      expect(mockAgreementLock).toHaveBeenCalledWith('update');
      const order = [
        mockUserFor,
        mockProposalLock,
        mockOfferLock,
        mockMembershipLock,
        mockAgreementLock,
      ].map((lock) => lock.mock.invocationCallOrder[0] ?? 0);
      expect(order).toEqual([...order].sort((a, b) => a - b));
      expect(order.at(-1)).toBeLessThan(
        (mockDb.update as ReturnType<typeof vi.fn>).mock
          .invocationCallOrder[0] ?? 0
      );
    });

    // Departure parity with a member removal: an open offer to a deleted
    // account can never be accepted, and it blocks any new offer for 7 days.
    it('withdraws open ownership offers to the user as ineligible, at the deletion time', async () => {
      mockReturning.mockResolvedValue([{ id: userId }]);

      await service.deleteAccount(userId);

      const tables = (mockDb.update as ReturnType<typeof vi.fn>).mock.calls.map(
        (call) => call[0]
      );
      const at = tables.indexOf(organizationOwnershipOffers);
      expect(at).toBeGreaterThan(-1);
      const deletedAt = (
        mockUpdateSet.mock.calls[0]?.[0] as { deletedAt: Date }
      ).deletedAt;
      expect(mockUpdateSet.mock.calls[at]?.[0]).toEqual({
        status: 'withdrawn',
        withdrawnReason: 'recipient_ineligible',
        respondedAt: deletedAt,
        updatedAt: deletedAt,
      });
      const { sql, params } = new PgDialect().sqlToQuery(
        mockUpdateWhere.mock.calls[at]?.[0] as SQL
      );
      expect(sql).toBe(
        '("organization_ownership_offers"."recipient_user_id" = $1 and "organization_ownership_offers"."status" = $2)'
      );
      expect(params).toEqual([userId, 'open']);
    });

    describe("the avatar's files (Codex-kk9nv.14)", () => {
      // The scrub nulls `avatarUrl`, but the files stayed public at a URL that
      // carries the user's id. They go straight after the commit, before the
      // token read: if that read failed, a retry would find no live user.
      const avatarUrl = `https://cdn-test.revelations.studio/avatars/${userId}/300x300-ffffffff/md.webp`;
      const started = vi.fn();
      const committed = vi.fn();

      beforeEach(() => {
        started.mockClear();
        committed.mockClear();
        mockUserFor.mockResolvedValue([{ avatarUrl }]);
        // A commit point to order against: the mock transaction otherwise
        // just runs its callback.
        (mockDb.transaction as ReturnType<typeof vi.fn>).mockImplementation(
          async (fn: (tx: unknown) => unknown) => {
            started();
            const result = await fn(mockDb);
            committed();
            return result;
          }
        );
      });

      afterEach(() => {
        (mockDb.transaction as ReturnType<typeof vi.fn>).mockImplementation(
          async (fn: (tx: unknown) => unknown) => fn(mockDb)
        );
      });

      it('reads the avatar under a row lock, so a concurrent upload waits for the scrub', async () => {
        mockReturning.mockResolvedValue([{ id: userId }]);
        const update = mockDb.update as ReturnType<typeof vi.fn>;
        const updatesBefore = update.mock.calls.length;

        await service.deleteAccount(userId);

        // NO KEY UPDATE still conflicts with the upload's and the removal's
        // own row locks.
        expect(mockUserFor).toHaveBeenCalledWith('no key update');
        // Inside the scrub's transaction: an autocommit read would drop the
        // lock at once.
        const [lockedAt] = mockUserFor.mock.invocationCallOrder;
        expect(lockedAt).toBeGreaterThan(
          started.mock.invocationCallOrder[0] ?? Infinity
        );
        expect(lockedAt).toBeLessThan(
          committed.mock.invocationCallOrder[0] ?? 0
        );
        // And before the scrub: read after it, the row is deleted, the read
        // matches nothing, and the folder is never named.
        expect(lockedAt).toBeLessThan(
          update.mock.invocationCallOrder[updatesBefore] ?? 0
        );
      });

      it('deletes the dropped folder after the commit and before the token read', async () => {
        mockReturning.mockResolvedValue([{ id: userId }]);

        await service.deleteAccount(userId);

        expect(mockDeleteDroppedAvatar).toHaveBeenCalledWith(
          userId,
          avatarUrl,
          'account-deleted'
        );
        const [committedAt] = committed.mock.invocationCallOrder;
        const [deletedAt] = mockDeleteDroppedAvatar.mock.invocationCallOrder;
        const [tokensReadAt] = mockSessionsWhere.mock.invocationCallOrder;
        expect(deletedAt).toBeGreaterThan(committedAt ?? Infinity);
        expect(tokensReadAt).toBeGreaterThan(deletedAt ?? Infinity);
      });

      it('still deletes the files when the token read fails', async () => {
        // A retry would find no live user, so this is the only chance.
        mockReturning.mockResolvedValue([{ id: userId }]);
        mockSessionsWhere.mockRejectedValueOnce(new Error('neon unavailable'));

        await expect(service.deleteAccount(userId)).rejects.toThrow();
        expect(mockDeleteDroppedAvatar).toHaveBeenCalledWith(
          userId,
          avatarUrl,
          'account-deleted'
        );
      });

      it('keeps the files when the transaction fails after the scrub', async () => {
        // The scrub's UPDATE succeeds, then withdrawing the proposals fails:
        // the transaction rolls back and the account keeps its avatar.
        mockReturning
          .mockResolvedValueOnce([{ id: userId }])
          .mockRejectedValueOnce(new Error('neon unavailable'));

        await expect(service.deleteAccount(userId)).rejects.toThrow();
        expect(committed).not.toHaveBeenCalled();
        expect(mockDeleteDroppedAvatar).not.toHaveBeenCalled();
      });

      it('keeps the files when the deletion is refused', async () => {
        mockOwnedOrgsWhere.mockResolvedValue([{ name: 'Studio Alpha' }]);

        await expect(service.deleteAccount(userId)).rejects.toThrow(
          AccountOwnsOrganizationError
        );
        expect(mockDeleteDroppedAvatar).not.toHaveBeenCalled();
      });

      it('still returns the session tokens when the file delete throws', async () => {
        // The deletion has committed: a failure here may cost the files, never
        // the sign-out of every device.
        mockReturning.mockResolvedValue([{ id: userId }]);
        mockDeleteDroppedAvatar.mockRejectedValueOnce(
          new Error('ASSETS_BUCKET not configured')
        );
        const error = vi.spyOn(
          (service as unknown as { obs: { error: (m: string) => void } }).obs,
          'error'
        );

        await expect(service.deleteAccount(userId)).resolves.toEqual([
          'tok-current',
        ]);
        // `avatarUrl` is already null: the folder is named here or nowhere.
        expect(error).toHaveBeenCalledWith(
          'Avatar files not deleted after account deletion',
          expect.objectContaining({
            userId,
            avatarFolder: '300x300-ffffffff',
            error: 'ASSETS_BUCKET not configured',
            stack: expect.stringContaining('ASSETS_BUCKET not configured'),
          })
        );
      });

      it("logs a failed query by its driver's reason, with no stack", async () => {
        // A failed query's message and stack both open with its SQL and
        // params, which hold this user's avatar folder (Codex-kk9nv.13).
        mockReturning.mockResolvedValue([{ id: userId }]);
        mockDeleteDroppedAvatar.mockRejectedValueOnce(
          Object.assign(
            new Error(`Failed query: insert …\nparams: avatars/${userId}/`),
            { cause: new Error('neon unavailable') }
          )
        );
        const error = vi.spyOn(
          (service as unknown as { obs: { error: (m: string) => void } }).obs,
          'error'
        );

        await service.deleteAccount(userId);

        expect(error).toHaveBeenCalledWith(
          'Avatar files not deleted after account deletion',
          expect.objectContaining({
            error: 'neon unavailable',
            stack: undefined,
          })
        );
      });
    });

    // Codex-kk9nv.15 (owner: "Purge on account deletion"). Stills are stored
    // immutable for a year, and an R2 delete does not evict the edge's copies.
    describe("the avatars' edge cache (Codex-kk9nv.15)", () => {
      const purgePrefixes = vi.fn();
      const logsOf = (target: IdentityService) =>
        (
          target as unknown as {
            obs: Record<'warn' | 'error', (...args: unknown[]) => void>;
          }
        ).obs;
      const withPurger = () =>
        new IdentityService({
          db: mockDb,
          environment: 'test',
          r2Service: mockR2Service,
          r2PublicUrlBase: 'https://cdn-test.revelations.studio',
          cdnPurger: { purgePrefixes },
        });

      beforeEach(() => {
        purgePrefixes.mockReset().mockResolvedValue({ ok: true });
        mockReturning.mockResolvedValue([{ id: userId }]);
      });

      it("purges every avatar under the user's prefix after the files are deleted, before the token read", async () => {
        await withPurger().deleteAccount(userId);

        expect(purgePrefixes).toHaveBeenCalledWith([
          `cdn-test.revelations.studio/avatars/${userId}`,
        ]);
        const [purgedAt] = purgePrefixes.mock.invocationCallOrder;
        const [deletedAt] = mockDeleteDroppedAvatar.mock.invocationCallOrder;
        const [tokensReadAt] = mockSessionsWhere.mock.invocationCallOrder;
        expect(purgedAt).toBeGreaterThan(deletedAt ?? Infinity);
        expect(tokensReadAt).toBeGreaterThan(purgedAt ?? Infinity);
      });

      it('still returns the session tokens when the purge fails, and logs why', async () => {
        purgePrefixes.mockResolvedValueOnce({
          ok: false,
          reason: 'HTTP 429: rate limited',
        });
        const target = withPurger();
        const error = vi.spyOn(logsOf(target), 'error');

        await expect(target.deleteAccount(userId)).resolves.toEqual([
          'tok-current',
        ]);
        expect(error).toHaveBeenCalledWith(
          'Avatar edge cache not purged after account deletion',
          { userId, error: 'HTTP 429: rate limited' }
        );
      });

      it('reads the session tokens without waiting for the purge', async () => {
        // The route clears the cached sessions with these tokens. A purge the
        // token read waited on could hang past the web's 10s abort and leave
        // every device signed in (Codex-na929). Here the purge answers only
        // once the tokens are read: a read that waits on it never finishes.
        let answerPurge: (result: { ok: true }) => void = () => {};
        purgePrefixes.mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              answerPurge = resolve;
            })
        );
        mockSessionsWhere.mockImplementationOnce(async () => {
          answerPurge({ ok: true });
          return [{ token: 'tok-current' }];
        });

        await expect(withPurger().deleteAccount(userId)).resolves.toEqual([
          'tok-current',
        ]);
      });

      it('hands the purge to waitUntil, so returning the tokens never waits on it', async () => {
        // The route clears the cached sessions only once these are returned.
        purgePrefixes.mockImplementationOnce(() => new Promise(() => {}));
        const deferred: Promise<unknown>[] = [];
        const target = new IdentityService({
          db: mockDb,
          environment: 'test',
          r2Service: mockR2Service,
          r2PublicUrlBase: 'https://cdn-test.revelations.studio',
          cdnPurger: { purgePrefixes },
          waitUntil: (promise) => deferred.push(promise),
        });

        // Resolves although the purge never settles.
        await expect(target.deleteAccount(userId)).resolves.toEqual([
          'tok-current',
        ]);
        expect(deferred).toHaveLength(1);
        expect(purgePrefixes).toHaveBeenCalledTimes(1);
      });

      it('still returns the tokens when waitUntil throws, and awaits the purge instead', async () => {
        // The deletion has committed: a spent ExecutionContext must not report
        // it failed, or the route never clears the cached sessions.
        // Settles a macrotask later, so only an awaited purge has settled by
        // the time deleteAccount resolves.
        let purgeSettled = false;
        purgePrefixes.mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              setTimeout(() => {
                purgeSettled = true;
                resolve({ ok: true });
              }, 20);
            })
        );
        const target = new IdentityService({
          db: mockDb,
          environment: 'test',
          r2Service: mockR2Service,
          r2PublicUrlBase: 'https://cdn-test.revelations.studio',
          cdnPurger: { purgePrefixes },
          waitUntil: () => {
            throw new Error('Illegal invocation');
          },
        });
        const warn = vi.spyOn(logsOf(target), 'warn');

        await expect(target.deleteAccount(userId)).resolves.toEqual([
          'tok-current',
        ]);
        expect(purgeSettled).toBe(true);
        expect(warn).toHaveBeenCalledWith(
          'Avatar edge cache purge not handed to waitUntil; awaited',
          { userId, error: 'Illegal invocation' }
        );
      });

      it('logs a missing purge config at error in production', async () => {
        const production = new IdentityService({
          db: mockDb,
          environment: 'production',
          r2Service: mockR2Service,
          r2PublicUrlBase: 'https://cdn-test.revelations.studio',
        });
        const error = vi.spyOn(logsOf(production), 'error');

        await production.deleteAccount(userId);

        expect(error).toHaveBeenCalledWith(
          'Avatar edge cache not purged after account deletion: no CDN purge configured',
          { userId }
        );
      });

      it('skips the purge with a warning when none is configured', async () => {
        const warn = vi.spyOn(logsOf(service), 'warn');

        await expect(service.deleteAccount(userId)).resolves.toEqual([
          'tok-current',
        ]);
        expect(warn).toHaveBeenCalledWith(
          'Avatar edge cache not purged after account deletion: no CDN purge configured',
          { userId }
        );
      });

      it('does not purge when the deletion is refused', async () => {
        mockOwnedOrgsWhere.mockResolvedValue([{ name: 'Acme' }]);

        await expect(withPurger().deleteAccount(userId)).rejects.toThrow();
        expect(purgePrefixes).not.toHaveBeenCalled();
      });
    });

    it('returns an empty list when the user holds no sessions', async () => {
      // Anti-vacuity for the test above: prove the assertion tracks the query
      // rather than passing on a fixed default.
      mockReturning.mockResolvedValue([{ id: userId }]);
      mockSessionsWhere.mockResolvedValue([]);
      await expect(service.deleteAccount(userId)).resolves.toEqual([]);
    });

    it('does NOT query for session tokens when deletion was blocked', async () => {
      // A blocked deletion must not look like a completed one to the caller.
      mockReturning.mockResolvedValue([{ id: userId }]);
      mockOwnedOrgsWhere.mockResolvedValue([{ name: 'Acme' }]);
      await expect(service.deleteAccount(userId)).rejects.toThrow();
      expect(mockSessionsWhere).not.toHaveBeenCalled();
    });

    it('blocks deletion and does NOT soft-delete when the user owns an organization', async () => {
      mockOwnedOrgsWhere.mockResolvedValue([
        { name: 'Studio Alpha' },
        { name: 'Studio Beta' },
      ]);

      await expect(service.deleteAccount(userId)).rejects.toThrow(
        AccountOwnsOrganizationError
      );
      // The block must happen BEFORE any write — the account survives.
      expect(mockDb.update).not.toHaveBeenCalled();
    });

    it('surfaces the owned organization names in the block error', async () => {
      mockOwnedOrgsWhere.mockResolvedValue([{ name: 'Studio Alpha' }]);

      await expect(service.deleteAccount(userId)).rejects.toThrow(
        /Studio Alpha/
      );
    });

    it('blocks deletion and does NOT soft-delete when the user has content or uploads', async () => {
      // Owns no org, but authored content exists → blocked until the full
      // creator-deletion lifecycle is designed (Codex-v1io7).
      mockExistsLimit.mockResolvedValue([{ id: 'content-1' }]);

      await expect(service.deleteAccount(userId)).rejects.toThrow(
        AccountHasContentError
      );
      expect(mockDb.update).not.toHaveBeenCalled();
    });

    describe('while a plan would still renew (owner decision 2026-12-28)', () => {
      const IN_A_MONTH = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      const plan = (over: Record<string, unknown> = {}) => ({
        id: 'plan-1',
        name: 'Gold',
        status: 'active',
        billingInterval: 'month',
        currentPeriodEnd: IN_A_MONTH,
        cancelAtPeriodEnd: false,
        disputedAt: null,
        organizationId: 'org-1',
        spaceName: 'Bone Deep',
        spaceSlug: 'bone-deep',
        spaceDeletedAt: null,
        ...over,
      });
      const portalPlan = (over: Record<string, unknown> = {}) =>
        plan({ id: 'plan-2', name: 'The gathering', ...over });

      beforeEach(() => {
        mockReturning.mockResolvedValue([{ id: userId }]);
      });

      it.each([
        ['runs', {}, 'renews'],
        ['has a payment due', { status: 'past_due' }, 'due'],
        ['is paused', { status: 'paused' }, 'paused'],
        ['is on hold for a dispute', { disputedAt: new Date() }, 'held'],
      ])('refuses, with nothing written, while one %s', async (_, over, state) => {
        for (const [read, row] of [
          [mockMemberships, plan(over)],
          [mockPortalPlans, portalPlan(over)],
        ] as const) {
          read.mockResolvedValue([row]);

          await expect(service.deleteAccount(userId)).rejects.toThrow(
            AccountHasRenewingPlansError
          );
          expect(mockDb.update).not.toHaveBeenCalled();
          expect(await service.listAccountPlans(userId)).toMatchObject([
            { id: row.id, state, openUntil: null },
          ]);
          read.mockResolvedValue([]);
        }
      });

      it.each([
        ['a member ended', { status: 'cancelling' }],
        ['Stripe says ends', { cancelAtPeriodEnd: true }],
        [
          'was ended with a payment due',
          { status: 'past_due', cancelAtPeriodEnd: true },
        ],
        [
          'was ended while it was paused',
          { status: 'paused', cancelAtPeriodEnd: true },
        ],
        [
          'was ended while it was on hold',
          { cancelAtPeriodEnd: true, disputedAt: new Date() },
        ],
      ])('lets them go once the plan is one %s', async (_, over) => {
        mockPortalPlans.mockResolvedValue([portalPlan(over)]);

        await expect(service.deleteAccount(userId)).resolves.toEqual([
          'tok-current',
        ]);
      });

      it('names what is paid for and still open, and only that', async () => {
        mockMemberships.mockResolvedValue([plan({ status: 'cancelling' })]);
        mockPortalPlans.mockResolvedValue([
          portalPlan({ status: 'past_due', cancelAtPeriodEnd: true }),
          portalPlan({
            status: 'cancelling',
            currentPeriodEnd: new Date(Date.now() - 1000),
          }),
        ]);

        const plans = await service.listAccountPlans(userId);

        expect(plans.map(({ state }) => state)).toEqual([
          'ending',
          'ending',
          'ending',
        ]);
        expect(plans.map(({ openUntil }) => openUntil)).toEqual([
          IN_A_MONTH.toISOString(),
          null,
          null,
        ]);
      });

      it('says which plan, and where it is ended', async () => {
        mockMemberships.mockResolvedValue([plan()]);
        await expect(service.deleteAccount(userId)).rejects.toThrow(
          "Your account wasn't deleted. Gold at Bone Deep still renews. End it first, then come back here."
        );

        mockPortalPlans.mockResolvedValue([
          portalPlan({ spaceName: null, spaceSlug: null }),
        ]);
        await expect(service.deleteAccount(userId)).rejects.toThrow(
          "Your account wasn't deleted. Gold at Bone Deep and The gathering still renew. End them first, then come back here."
        );
      });

      // Its payment page was open during the first ask. A plan's row names the
      // user, so it has committed once the scrub holds theirs exclusively.
      it('refuses after the scrub when a plan started after the first ask', async () => {
        mockMemberships
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([plan()]);
        const update = mockDb.update as ReturnType<typeof vi.fn>;

        await expect(service.deleteAccount(userId)).rejects.toThrow(
          AccountHasRenewingPlansError
        );

        const [scrubbedAt] = update.mock.invocationCallOrder;
        const secondAskAt = mockMemberships.mock.invocationCallOrder[1];
        expect(update.mock.calls[0]?.[0]).toBe(users);
        expect(scrubbedAt).toBeLessThan(secondAskAt ?? 0);
        // Nothing past the scrub was written, and the throw rolls it back.
        expect(update).toHaveBeenCalledTimes(1);
      });

      // Taking it up again is refused while the other runs, so it can't renew;
      // and its space shows only the other, so nobody could end it there.
      it('a paused membership left behind another in its space keeps nobody', async () => {
        mockMemberships.mockResolvedValue([
          plan({ status: 'cancelling' }),
          plan({ id: 'plan-0', status: 'paused' }),
        ]);
        await expect(service.deleteAccount(userId)).resolves.toBeDefined();

        mockMemberships.mockResolvedValue([
          plan({ status: 'cancelling' }),
          plan({ id: 'plan-0', status: 'paused', organizationId: 'org-2' }),
        ]);
        await expect(service.deleteAccount(userId)).rejects.toThrow(
          AccountHasRenewingPlansError
        );
      });

      it('a space that is closed is said to be', async () => {
        mockMemberships.mockResolvedValue([
          plan({ spaceDeletedAt: new Date() }),
        ]);
        expect(await service.listAccountPlans(userId)).toMatchObject([
          { space: { slug: 'bone-deep', closed: true } },
        ]);
      });
    });

    it('throws UserNotFoundError when no active user row is updated', async () => {
      mockReturning.mockResolvedValue([]); // already deleted / nonexistent

      await expect(service.deleteAccount('ghost')).rejects.toThrow(
        UserNotFoundError
      );
      expect(mockDeleteDroppedAvatar).not.toHaveBeenCalled();
    });
  });
});
