/**
 * Cloudflare KV Secondary Storage Adapter
 *
 * Provides a unified session caching layer for Better Auth's secondaryStorage interface.
 * This adapter enables all workers to use the same KV namespace for session caching,
 * reducing database load and ensuring consistency across the platform.
 *
 * Better Auth's secondaryStorage is used for:
 * - Session caching (reduces database queries)
 * - Token storage (verification tokens, password reset tokens)
 *
 * SINGLE OWNER of session entries in AUTH_SESSION_KV (Codex-kgrdp.7). Better
 * Auth writes them from inside the auth worker's own request, where the write
 * is awaited, and deletes them on sign-out / revocation. Nothing else may
 * write a session entry into this namespace — the session middleware in
 * `session-auth.ts` and `@codex/worker-utils` are read-only consumers.
 *
 * Key format (Better Auth 1.4, `db/internal-adapter`):
 * - `<sessionToken>`          -> `{ session, user }`, TTL = session lifetime
 * - `active-sessions-<userId>` -> `[{ token, expiresAt }]`, TTL = furthest expiry
 * A reader looks the session up under the BARE token. There is deliberately no
 * `session:` prefix: a second implementation used one, wrote nothing that
 * survived the response, and cost a guaranteed-miss KV read per validation.
 *
 * TTL: Set based on session/token expiration times.
 */

/// <reference types="@cloudflare/workers-types" />

/**
 * Better Auth's SecondaryStorage interface
 * Defines the contract for cache storage operations
 */
export interface SecondaryStorage {
  /**
   * Retrieve a value from cache
   * @param key - Cache key
   * @returns Parsed value or null if not found
   */
  get: (key: string) => Promise<unknown>;

  /**
   * Store a value in cache
   * @param key - Cache key
   * @param value - JSON string to store
   * @param ttl - Time-to-live in seconds (optional)
   */
  set: (key: string, value: string, ttl?: number) => Promise<void>;

  /**
   * Delete a value from cache
   * @param key - Cache key to delete
   */
  delete: (key: string) => Promise<void>;
}

import {
  type Logger,
  ObservabilityClient as ObsClientImpl,
} from '@codex/observability';

const fallbackObs: Logger = new ObsClientImpl('kv-secondary-storage');

/**
 * What a log says of a key: its kind. A session's key is its own token
 * (BetterAuth's 32 letters and digits), so neither the key nor a part of it is
 * ever written down.
 */
function kindOf(key: string): 'session' | 'active-sessions' | 'other' {
  if (key.startsWith('active-sessions-')) return 'active-sessions';
  return /^[a-zA-Z0-9]{32}$/.test(key) ? 'session' : 'other';
}

/** Why it failed. A value that is not JSON is not quoted, as its error would. */
function reasonOf(error: unknown): string {
  if (error instanceof SyntaxError) return 'The value is not JSON';
  return error instanceof Error ? error.message : String(error);
}

/**
 * Create a KV-backed secondary storage adapter for Better Auth
 *
 * This adapter wraps Cloudflare KV to provide Better Auth's secondaryStorage interface.
 * It handles JSON serialization/deserialization and TTL-based expiration.
 *
 * @param kv - Cloudflare KV namespace binding
 * @param obs - Optional observability client for logging (if not provided, uses console.error)
 * @returns SecondaryStorage adapter
 *
 * @example
 * ```typescript
 * import { createKVSecondaryStorage } from '@codex/security';
 *
 * const storage = createKVSecondaryStorage(env.AUTH_SESSION_KV, obs);
 *
 * // Use with Better Auth
 * betterAuth({
 *   secondaryStorage: storage,
 *   // ... other config
 * });
 * ```
 */
export function createKVSecondaryStorage(
  kv: KVNamespace,
  obs?: Logger
): SecondaryStorage {
  return {
    async get(key: string): Promise<unknown> {
      try {
        const value = await kv.get(key);
        if (!value) {
          return null;
        }
        return JSON.parse(value);
      } catch (error) {
        // Log error but don't throw - graceful degradation
        const errorMessage = '[KV Secondary Storage] Get error';
        const context = {
          kind: kindOf(key),
          error: reasonOf(error),
        };

        (obs ?? fallbackObs).warn(errorMessage, context);
        return null;
      }
    },

    async set(key: string, value: string, ttl?: number): Promise<void> {
      try {
        if (ttl) {
          await kv.put(key, value, { expirationTtl: ttl });
        } else {
          await kv.put(key, value);
        }
      } catch (error) {
        // Log error but don't throw - cache write failure shouldn't break auth
        const errorMessage = '[KV Secondary Storage] Set error';
        const context = {
          kind: kindOf(key),
          ttl,
          error: reasonOf(error),
        };

        (obs ?? fallbackObs).warn(errorMessage, context);
      }
    },

    async delete(key: string): Promise<void> {
      try {
        await kv.delete(key);
      } catch (error) {
        // Logged, never thrown: one refusal must not stop the caller from
        // deleting the rest.
        const errorMessage = '[KV Secondary Storage] Delete error';
        const context = {
          kind: kindOf(key),
          error: reasonOf(error),
        };

        (obs ?? fallbackObs).warn(errorMessage, context);
      }
    },
  };
}
