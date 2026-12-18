import { z } from 'zod';
import { SEARCH_MAX_QUERY_LENGTH, stripNul } from '../pure/search';

/**
 * Free-text search validation — the single source of truth for every `search`
 * facet on the platform.
 *
 * ## Why this file exists
 *
 * There were twelve independent `search: z.string()` declarations across
 * `@codex/validation` and `apps/web/src/lib/remote`. Ten set no minimum at
 * all; the other two were written `z.string().trim().min(1)`, which rejects
 * only the empty string. So all twelve let a ONE-CHARACTER query reach a
 * `LIKE '%a%'` and scan the whole table.
 *
 * Note how the drift survived: because those two were `.trim().min(1)`, a
 * literal grep for `z.string().min` matched NONE of the twelve. Twelve
 * copies of a rule is twelve chances for one to be written without it, and
 * no spelling to grep for. Hence one builder, here, with the reasoning
 * beside it.
 */

// ============================================================================
// The server schema
// ============================================================================

/**
 * Build the schema for an optional free-text `search` query parameter.
 *
 * - **trims**, so `'   '` normalises to `''` rather than becoming a
 *   whitespace `LIKE` pattern that matches most rows;
 * - **caps length**, bounding the pattern the database has to compile;
 * - is **`.optional()`**, because every search facet on the platform is.
 *
 * ## Deliberately NOT `.min(SEARCH_MIN_QUERY_LENGTH)`
 *
 * A server-side minimum turns a legal short search into a 400. A user typing
 * "Bo" on the way to "Bones" would get a validation error instead of results,
 * and any caller that did not know about the floor — a curl, a bookmarked
 * `?search=Bo`, a stale client build — would break rather than degrade.
 *
 * The floor is a PERFORMANCE gate, and a performance gate belongs where the
 * request is ISSUED, not where it is validated. So 1-2 characters parse fine
 * here and return 200 (with a scan); the client is what declines to issue
 * them. See {@link gateSearchQuery}.
 *
 * Drops a NUL first ({@link stripNul}), then trims and caps.
 *
 * @param maxLength - Maximum accepted length after NUL is dropped and the value
 *   trimmed (default {@link SEARCH_MAX_QUERY_LENGTH})
 *
 * @example
 * ```typescript
 * export const contentQuerySchema = paginationSchema.extend({
 *   search: createSearchQuerySchema(255),
 * });
 * ```
 */
export const createSearchQuerySchema = (
  maxLength: number = SEARCH_MAX_QUERY_LENGTH
) =>
  z
    .string()
    .transform(stripNul)
    .pipe(
      z
        .string()
        .trim()
        .max(maxLength, `Search query must be ${maxLength} characters or less`)
    )
    .optional();
