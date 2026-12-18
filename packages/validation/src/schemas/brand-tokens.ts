import { z } from 'zod';
import {
  TOKEN_OVERRIDE_MAX_ENTRIES,
  tokenOverrideEntryProblem,
} from '../pure/brand-tokens';

/**
 * The brand save's token-override field. The rule it applies to each entry,
 * and why, is `pure/brand-tokens.ts`: browser code reads it from
 * `@codex/validation/pure` without loading a schema (Codex-4mxee.10.17).
 */

/**
 * A token-override map as the brand editor saves it: a JSON string.
 *
 * - **Null, absent or empty** clears the map, as before.
 * - **Text that isn't JSON passes unchecked.** The brand page sends a stored
 *   map it couldn't read back unchanged, so a failed read can't blank it
 *   (Codex-cijzb). Every reader parses inside a try and renders nothing from
 *   it, so it can't reach a style.
 * - **JSON must be an object** of at most {@link TOKEN_OVERRIDE_MAX_ENTRIES}
 *   entries, each passing {@link tokenOverrideEntryProblem}. A failing entry
 *   is a 400 whose `details` name the key, for an API client. The studio
 *   never sends one, since its load drops whatever this refuses, and its
 *   toast shows only the message. Nothing is stripped, so a save never
 *   reports what it didn't keep.
 */
export const tokenOverridesJsonSchema = z
  .string()
  .nullable()
  .optional()
  .superRefine((json, ctx) => {
    if (!json) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      return;
    }
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Token overrides are a JSON object',
      });
      return;
    }
    const entries = Object.entries(parsed);
    if (entries.length > TOKEN_OVERRIDE_MAX_ENTRIES) {
      ctx.addIssue({
        code: 'custom',
        message: `Too many token overrides (${TOKEN_OVERRIDE_MAX_ENTRIES} limit)`,
      });
      return;
    }
    for (const [key, value] of entries) {
      const problem = tokenOverrideEntryProblem(key, value);
      if (problem) {
        ctx.addIssue({ code: 'custom', message: problem, path: [key] });
      }
    }
  });
