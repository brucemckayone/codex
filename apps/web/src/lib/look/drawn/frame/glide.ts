/** The patch behind where they are slides over from where they were, stretching as it goes. */
export function glide(
  el: Element,
  from: number,
  pseudoElement: '::before' = '::before'
): void {
  if (!from || typeof el.animate !== 'function') return;
  const stretch = 1 + Math.min(0.5, Math.abs(from) / 320);
  el.animate(
    [
      { transform: `translateX(${from}px)` },
      {
        transform: `translateX(${from * 0.42}px) scale(${stretch}, .88)`,
        offset: 0.34,
      },
      {
        transform: `translateX(${-from * 0.035}px) scale(.97, 1.03)`,
        offset: 0.74,
      },
      { transform: 'none' },
    ],
    { duration: 460, easing: 'cubic-bezier(.3,.1,.2,1)', pseudoElement }
  );
}
