/** How large the words on a wall are. PURE: the server decides, so nothing moves when the page starts. */

/** By how long it is: a short title can fill the wall. */
export type Size = 'l0' | 'l1' | 'l2' | 'l3';
const by = (length: number, some: number, many: number): Size => {
  if (length > many) return 'l3';
  return length > some ? 'l2' : 'l1';
};
export const titleSize = (title: string): Size =>
  title.length <= 9 ? 'l0' : by(title.length, 26, 48);
export const nameSize = (name: string): Size => by(name.length, 22, 46);
export const quoteSize = (quote: string): Size => by(quote.length, 110, 190);
