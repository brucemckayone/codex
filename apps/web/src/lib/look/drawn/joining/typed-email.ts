/**
 * The email they typed goes along from one of these pages to the next: tried
 * in Sign in, it stands in Join and in "Forgotten your password?" already.
 *
 * It stays in this tab (`sessionStorage`), and is gone once they are in or the
 * tab is closed. Never in an address, where it would be kept in a history, a
 * log and the next site's referrer; and never the password.
 */
import type { Attachment } from 'svelte/attachments';

const KEY = 'codex:typed-email';

/** A browser may refuse its store: then nothing goes along, as before. */
function store(what: (kept: Storage) => void) {
  try {
    what(sessionStorage);
  } catch {
    // Nothing to say: they type it once more.
  }
}

/** They are in. */
export const forgetEmail = () => store((kept) => kept.removeItem(KEY));

/** On a field for an email: what was typed before, unless it has something; and what is typed now, for the next. */
export const typedEmail: Attachment<HTMLInputElement> = (field) => {
  if (!field.value) {
    store((kept) => {
      field.value = kept.getItem(KEY) ?? '';
    });
  }
  const keep = () =>
    store((kept) => {
      const typed = field.value.trim();
      if (typed) kept.setItem(KEY, typed);
      else kept.removeItem(KEY);
    });
  field.addEventListener('input', keep);
  return () => field.removeEventListener('input', keep);
};
