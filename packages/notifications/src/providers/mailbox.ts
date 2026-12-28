/**
 * "Name <address>", as a mail service reads it.
 *
 * A name is whatever somebody called their space or themselves. Left bare, a
 * comma in it starts a second address and a line break ends the header, and
 * the service may then refuse the whole email. So a name of plain words goes
 * as it is, which is the form Resend documents, and any other goes in quotes
 * (RFC 5322, 3.2.4).
 */

/** Nothing a header needs quotes for: letters of any script, digits, spaces, a few marks. */
const PLAIN_NAME = /^[\p{L}\p{M}\p{N} &'’_-]+$/u;

/**
 * A name on one line: no control characters, line breaks or marks that turn
 * the reading direction, which could make a name read as another. The joiner
 * inside an emoji stays.
 */
export function oneLine(name: string): string {
  return name
    .replace(/[\p{Cc}\u2028\u2029]+/gu, ' ')
    .replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** `email` with a name before it, or alone when there is no name to say. */
export function mailbox(email: string, name?: string | null): string {
  const said = oneLine(name ?? '');
  if (!said) return email;
  return PLAIN_NAME.test(said)
    ? `${said} <${email}>`
    : `"${said.replace(/["\\]/g, '\\$&')}" <${email}>`;
}
