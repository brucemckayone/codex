/**
 * Purges Cloudflare's edge cache for one zone (Codex-kk9nv.15).
 *
 * Stills are stored `immutable` for a year, and deleting an R2 object does not
 * evict the copies Cloudflare's cache holds for the bucket's custom domain:
 * anyone holding the URL keeps loading it until the edge evicts it. A purge is
 * the only way to make a delete reach the edge. Browser caches cannot be
 * purged.
 *
 * The token needs the zone's Cache Purge permission and nothing else.
 */

/** The API's own limit on prefixes in one purge request. */
const MAX_PREFIXES_PER_PURGE = 100;

/**
 * URLs in one purge by URL. The smallest per-request limit a plan has had;
 * the Front's purge sends one or two (Codex-4mxee.13.2).
 */
const MAX_URLS_PER_PURGE = 30;

/**
 * How long a purge may take before it is given up, wherever it runs. A
 * Workers subrequest has no time limit of its own. Run in `waitUntil` after
 * the response (account deletion does), it must fit that work's limited time
 * after the response; awaited, it never holds its caller longer than this.
 */
const DEFAULT_PURGE_TIMEOUT_MS = 5_000;

export type CdnPurgeResult = { ok: true } | { ok: false; reason: string };

/**
 * A purge by URL's answer. A failure says what it was, so a caller can retry
 * by it: the HTTP status (none for a timeout or a network failure) and the
 * codes of Cloudflare's `errors`.
 */
export type CdnUrlPurgeResult =
  | { ok: true }
  | { ok: false; reason: string; status?: number; codes: number[] };

export interface CdnCachePurgerConfig {
  zoneId: string;
  apiToken: string;
  /** Default {@link DEFAULT_PURGE_TIMEOUT_MS}. */
  timeoutMs?: number;
  /** Test seam; the global `fetch` otherwise. */
  fetch?: typeof fetch;
}

export class CdnCachePurger {
  constructor(private readonly config: CdnCachePurgerConfig) {}

  /**
   * Purge everything cached under each prefix: a hostname and path with no
   * scheme, such as `cdn.example.com/avatars/u1`.
   *
   * Never throws, and never takes longer than the timeout. A purge follows a
   * change that has already happened, so a failure is returned for the caller
   * to log, never raised over that change.
   */
  async purgePrefixes(prefixes: readonly string[]): Promise<CdnPurgeResult> {
    if (prefixes.length === 0) return { ok: true };
    if (prefixes.length > MAX_PREFIXES_PER_PURGE) {
      return {
        ok: false,
        reason: `${prefixes.length} prefixes; one purge takes at most ${MAX_PREFIXES_PER_PURGE}`,
      };
    }

    const result = await this.send({ prefixes });
    // Narrowed by `in`: the discriminant alone does not narrow under every
    // consumer's compiler settings (apps/web type-checks this source).
    return 'reason' in result
      ? { ok: false, reason: result.reason }
      : { ok: true };
  }

  /**
   * Purge each URL's cached copy, a `cache.put()` entry included: whole URLs
   * with their scheme, such as `https://acme.example.com/page`.
   *
   * Never throws, and never takes longer than the timeout, as
   * {@link purgePrefixes}.
   */
  async purgeUrls(urls: readonly string[]): Promise<CdnUrlPurgeResult> {
    if (urls.length === 0) return { ok: true };
    if (urls.length > MAX_URLS_PER_PURGE) {
      return {
        ok: false,
        reason: `${urls.length} URLs; one purge takes at most ${MAX_URLS_PER_PURGE}`,
        codes: [],
      };
    }
    return this.send({ files: urls });
  }

  private async send(
    purge: { prefixes: readonly string[] } | { files: readonly string[] }
  ): Promise<CdnUrlPurgeResult> {
    // Called bare: workerd rejects a `fetch` invoked as another object's method.
    const send = this.config.fetch ?? fetch;
    const timeoutMs = this.config.timeoutMs ?? DEFAULT_PURGE_TIMEOUT_MS;
    // Kept, so a timeout is recognised by the signal itself, whatever error a
    // runtime's fetch rejects with, and also when it fires during the body.
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      const res = await send(
        `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(this.config.zoneId)}/purge_cache`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.config.apiToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(purge),
          signal,
        }
      );
      const text = await res.text();
      const body = parseJson(text) as {
        success?: boolean;
        errors?: unknown;
      } | null;
      if (res.ok && body?.success === true) return { ok: true };
      // The API's `errors` when it names any, else the whole body. Not JSON
      // (an HTML 5xx page, say): its text says more than `null`.
      const errors = body?.errors;
      const named = Array.isArray(errors) && errors.length > 0;
      const detail = body ? JSON.stringify(named ? errors : body) : text;
      return {
        ok: false,
        reason: `HTTP ${res.status}: ${detail.slice(0, 300)}`,
        status: res.status,
        codes: named ? errorCodes(errors) : [],
      };
    } catch (error) {
      if (signal.aborted) {
        return {
          ok: false,
          reason: `timed out after ${timeoutMs}ms`,
          codes: [],
        };
      }
      return {
        ok: false,
        reason: error instanceof Error ? error.message : String(error),
        codes: [],
      };
    }
  }
}

/** The numeric `code` of each of the API's `errors`. */
function errorCodes(errors: readonly unknown[]): number[] {
  return errors.flatMap((error) => {
    const code = (error as { code?: unknown } | null)?.code;
    return typeof code === 'number' ? [code] : [];
  });
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
