/**
 * With only the name to write, every other word on the page waits. The page's
 * pictures stay: it is still their page, with nothing on it to read.
 *
 * Words are found by what they are and not by where: each page has its own
 * parts, and one drawn next year is hushed by this too.
 */
const letters = (text: string | null) => (text ?? '').replace(/\s+/g, '');

/** The name again, for the eye only: some pages write it twice, in two inks. */
function isNameAgain(on: Element, name: Element): boolean {
  const copy = on.closest('[aria-hidden="true"]');
  return !!copy && letters(copy.textContent) === letters(name.textContent);
}

export function hushAround(root: Element, name: Element): void {
  const texts = root.ownerDocument.createTreeWalker(root, 4 /* text */);
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const on = node.parentElement;
    if (!on || !node.nodeValue?.trim() || on.closest('script, style')) continue;
    const isName = name.contains(on) || isNameAgain(on, name);
    if (on.hasAttribute('data-hush') === isName)
      on.toggleAttribute('data-hush', !isName);
  }
}
