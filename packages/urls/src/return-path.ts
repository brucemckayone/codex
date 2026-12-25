/**
 * Where to send somebody on after they sign in, from a value that came in an
 * address or a form. The one rule for it: every place that sends a person on
 * asks this.
 */

/** Longer than any page's own address with its choices in it. */
const MAX_LENGTH = 1000;

/** Only gives a path something to be read against; it is never visited. */
const HERE = 'https://here.invalid';

/** Pages that send a person on themselves: going back to one goes in a circle. */
const SIGN_IN_PAGES: ReadonlySet<string> = new Set([
  '/login',
  '/register',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
]);

/**
 * The path to go to when it is one of this same address's own pages, with its
 * query and hash, or null when it is anything else. The caller has its own
 * page for null.
 *
 * The value is read as a browser reads it, and what comes OUT is checked, not
 * only what went in: a browser takes `\` for `/`, drops tabs and line breaks,
 * and tidies `/.//name` to `//name`, which is another site's address wherever
 * the path is used next. What is handed back is the tidied path, so nobody
 * reads it a second way.
 */
export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > MAX_LENGTH) return null;
  if (!value.startsWith('/') || /[\\\p{Cc}]/u.test(value)) return null;

  let url: URL;
  try {
    url = new URL(value, HERE);
  } catch {
    return null;
  }
  if (url.origin !== HERE || url.pathname.startsWith('//')) return null;
  if (SIGN_IN_PAGES.has(url.pathname.replace(/\/+$/, ''))) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}
