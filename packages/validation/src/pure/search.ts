/**
 * Free-text search's zod-free half (Codex-4mxee.10.17): the floor, the cap,
 * NUL handling and the client gate. Browser code takes these from
 * `@codex/validation/pure`, so a search box loads no schema; the server
 * schema built from them is `shared/search-schema.ts`.
 */

// ============================================================================
// The floor
// ============================================================================

/**
 * The minimum query length at which a free-text search is worth ISSUING: 3.
 *
 * The reason is mechanical, not taste. A trigram is three characters.
 * Postgres `pg_trgm` extracts the trigram set from the search pattern and
 * probes its GIN index with it, so a pattern shorter than three characters
 * yields no extractable trigram, leaves the planner with nothing to probe
 * with, and falls back to a sequential scan of the whole table.
 *
 * Two characters is therefore not "nearly as good as three" — it is a
 * different execution plan, and it is precisely the plan this floor exists
 * to prevent. DO NOT relax this to 2 to make short searches "work": below
 * three the index cannot be used at all, so every keystroke costs a full
 * table scan.
 *
 * Enforced in the CLIENT via {@link gateSearchQuery}, never as a server-side
 * `.min(3)` — see {@link createSearchQuerySchema} for why.
 */
export const SEARCH_MIN_QUERY_LENGTH = 3;

/**
 * The default search cap, after NUL is dropped and the value trimmed: the
 * content lists take 255. Some facets pass a smaller one.
 */
export const SEARCH_MAX_QUERY_LENGTH = 255;

/**
 * Drops NUL (U+0000) from a text value (Codex-osuqt). Postgres refuses NUL in
 * text (22021), so one in a search, slug or topic from a URL was a 500 and an
 * error-level log any visitor could raise. For FREE TEXT only: dropping it
 * changes no legitimate search. An exact-match identifier (a slug, a topic)
 * refuses one instead ({@link hasNoNul}), because a rewritten identifier can
 * name a different row, or none at all.
 */
export const stripNul = (value: string): string => value.replaceAll('\0', '');

/** True when a value carries no NUL: the refine for an exact-match identifier. */
export const hasNoNul = (value: string): boolean => !value.includes('\0');

/**
 * A search URL param normalised the way {@link createSearchQuerySchema} does
 * (NUL dropped, trimmed), then cut to `maxLength` rather than refused, for a
 * server load that forwards it (Codex-osuqt). An over-long `?q=` would
 * otherwise reach the API as a 400, which a page logs at error level as its
 * own contract bug. Returns `''` for no search.
 */
export function boundSearchParam(
  raw: string | null | undefined,
  maxLength: number = SEARCH_MAX_QUERY_LENGTH
): string {
  return stripNul(raw ?? '')
    .trim()
    .slice(0, maxLength);
}

// ============================================================================
// The client gate
// ============================================================================

/**
 * The CLIENT-SIDE gate. Normalises a raw search input into the value a query
 * may be issued with, or `null` when no query should be issued at all.
 *
 * `null` is the "no search" signal both kinds of call site already speak:
 * URL writers delete the param on `null`, and remote-arg builders omit the
 * key (`...(gated && { search: gated })`).
 *
 * Empty input and below-floor input both return `null`, and that is
 * deliberate: to the database, "the user has typed one letter" and "the user
 * has typed nothing" are the same request — an unfiltered list — and only
 * one of the two costs a full table scan.
 *
 * @example
 * ```typescript
 * // URL-backed page: don't put a below-floor value in the URL at all.
 * updateFilters({ q: gateSearchQuery(value) });
 *
 * // Client-issued remote query: omit the arg below the floor.
 * const search = $derived(gateSearchQuery(page.url.searchParams.get('search')));
 * const rows = $derived(listContent({ ...(search && { search }) }));
 * ```
 */
export function gateSearchQuery(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? '').trim();
  return trimmed.length >= SEARCH_MIN_QUERY_LENGTH ? trimmed : null;
}

/**
 * True when `raw` is a NON-EMPTY search input that has not yet reached the
 * floor — i.e. the user has typed something, but too little to issue.
 *
 * This distinction is the whole client gate, because the three cases need
 * three different actions and only two of them are "no search":
 *
 * | input        | `gateSearchQuery` | this | what the client should do        |
 * |--------------|-------------------|------|----------------------------------|
 * | `'Bones'`    | `'Bones'`         | `false` | issue the query               |
 * | `'Bo'`       | `null`            | `true`  | HOLD — issue nothing, and      |
 * |              |                   |         | change nothing                 |
 * | `''`         | `null`            | `false` | CLEAR any active search        |
 *
 * Collapsing "hold" into "clear" is the bug worth naming: on a page whose
 * search lives in the URL, editing `?q=Bones` down to `Bo` would drop the
 * param, which navigates, which re-renders the input from the URL — so the
 * box empties itself under the user mid-edit and the full catalogue returns.
 * Holding leaves the URL (and the results, and the input) untouched until
 * the third character arrives.
 *
 * @example
 * ```typescript
 * function onSearchSubmit(value: string) {
 *   if (isSearchQueryBelowFloor(value)) return; // hold
 *   updateFilters({ q: gateSearchQuery(value) }); // issue, or clear on ''
 * }
 * ```
 */
export function isSearchQueryBelowFloor(
  raw: string | null | undefined
): boolean {
  const length = (raw ?? '').trim().length;
  return length > 0 && length < SEARCH_MIN_QUERY_LENGTH;
}
