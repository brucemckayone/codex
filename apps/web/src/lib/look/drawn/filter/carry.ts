/**
 * A press on one of the filter's links, for a page that goes there itself:
 * Search lies over a page, and going to the address would run that page's
 * loads and shut it. A press that asks for another tab stays the browser's.
 */
export type Go = (href: string) => void;

export function carry(
  event: MouseEvent,
  href: string,
  go: Go | undefined
): void {
  if (!go || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  // Kit leaves a press alone once somebody has taken it.
  event.preventDefault();
  go(href);
}
