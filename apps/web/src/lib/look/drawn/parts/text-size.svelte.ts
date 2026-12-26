/**
 * How much larger than ordinary somebody has made the text: 1, or more. One
 * thing a rem wide is watched for as long as the space is open, so nobody asks
 * the page for it, and it is right again when they change it.
 */
let size = $state(1);
let watching = false;

export const textSize = (): number => size;

/** Only the browser knows: from `onMount`. The server draws for ordinary text. */
export function watchTextSize(): void {
  if (watching) return;
  watching = true;
  const rem = document.createElement('i');
  rem.setAttribute('aria-hidden', 'true');
  rem.style.cssText =
    'position:absolute;top:0;left:0;width:1rem;height:0;visibility:hidden';
  document.body.appendChild(rem);
  new ResizeObserver((entries) => {
    const wide = entries[entries.length - 1]?.contentRect.width;
    size = Math.max(1, (wide ?? 0) / 16);
  }).observe(rem);
}
