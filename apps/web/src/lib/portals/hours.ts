/** H portal.js `hours`: a portal's time as its pages write it, "35 min", "1 h", "2 h 18 min". */
export function hours(min: number): string {
  if (min < 60) return `${min} min`;
  const rest = min % 60;
  return `${Math.floor(min / 60)} h${rest ? ` ${rest} min` : ''}`;
}
