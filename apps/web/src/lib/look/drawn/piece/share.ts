/**
 * Send a page to somebody: the phone's own sheet where there is one, else its
 * address, copied. What happened is answered, for the page to say.
 */
export type Sent = 'sent' | 'copied' | 'dropped' | 'failed';

export async function share(what: {
  title: string;
  url: string;
}): Promise<Sent> {
  // A computer's sheet is slower than a copied link, so only where a finger is.
  if (matchMedia('(pointer: coarse)').matches && navigator.share) {
    try {
      await navigator.share(what);
      return 'sent';
    } catch (thrown) {
      // Put away by them: nothing went wrong.
      if (thrown instanceof DOMException && thrown.name === 'AbortError') {
        return 'dropped';
      }
    }
  }
  try {
    if (navigator.clipboard) await navigator.clipboard.writeText(what.url);
    else if (!copyByHand(what.url)) return 'failed';
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** Where the clipboard is missing: a page not served securely. */
function copyByHand(text: string): boolean {
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.appendChild(field);
  field.select();
  const done = document.execCommand('copy');
  field.remove();
  return done;
}
