/**
 * An address, copied. The browser may have no clipboard (a page that is not
 * served securely) or refuse it: then the old way, by a field nobody sees. It
 * goes into `within`, because an open dialog takes the focus back from
 * anything outside it, and what was picked with it.
 *
 * @returns False when neither worked: the page then shows the address itself.
 */
export async function copyText(
  text: string,
  within: HTMLElement
): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyByHand(text, within);
  }
}

function copyByHand(text: string, within: HTMLElement): boolean {
  const had = document.activeElement;
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  // 16px: below that an iPhone zooms in on it.
  field.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
  within.appendChild(field);
  // What is copied is what is picked where the focus is; `select` alone need not move it.
  field.focus({ preventScroll: true });
  field.select();
  let done = false;
  try {
    done = document.execCommand('copy');
  } catch {
    // Not here either.
  }
  field.remove();
  if (had instanceof HTMLElement) had.focus({ preventScroll: true });
  return done;
}
