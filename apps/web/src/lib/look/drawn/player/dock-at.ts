/** Where the dock is on a phone, or the bar at the foot of a computer. */
export function dock(): DOMRect {
  const bar = matchMedia('(min-width: 64rem)').matches;
  const box = document
    .querySelector(bar ? '.dr-act__bar' : '.dr-dock')
    ?.getBoundingClientRect();
  if (box && box.width > 60 && box.height > 20) return box;
  // A page with nothing at its foot: the middle of it, where that would be.
  const across = Math.min(400, innerWidth);
  return new DOMRect((innerWidth - across) / 2, innerHeight - 76, across, 76);
}
