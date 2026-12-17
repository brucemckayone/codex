/**
 * The stored branding `tokenOverrides` (a JSON string) as a map, for the
 * Front's reads of the brand's own keys (its shader colours, its poster's
 * name). A missing, malformed or non-object value reads as no overrides. That
 * is a state a row can stay in: the save schema lets text that isn't JSON
 * through on purpose, and the studio saves it back unchanged
 * (`tokenOverridesJsonSchema`, Codex-cijzb).
 */
export function parseStoredOverrides(
  raw: string | null | undefined
): Readonly<Record<string, unknown>> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}
