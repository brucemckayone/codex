import type { TemplateData } from '../types';

/** A link that lets in whoever holds it: it has a `token` of its own. */
function opensByItself(value: unknown): boolean {
  if (typeof value !== 'string' || !URL.canParse(value)) return false;
  return new URL(value).searchParams.has('token');
}

/**
 * What the email log keeps of a letter's data: all of it, but for a link that
 * confirms an address or sets a new password. That one is for the reader's own
 * mailbox, and nothing here reads it again. The rest stays, because the sweeps
 * find their own emails by it.
 */
export function loggedData(data: TemplateData): TemplateData {
  return Object.fromEntries(
    Object.entries(data).filter(([, value]) => !opensByItself(value))
  );
}
