/**
 * How far down each long list somebody has gone, by its name and address, for
 * this visit: Back finds the same list. Written by a press only, so the
 * server never holds anything here.
 */
import { SvelteMap } from 'svelte/reactivity';

const KEPT = 60;
const shown = new SvelteMap<string, number>();

/** How many of `total` show: what they asked for, else the first few. A list a couple longer than that is shown whole. */
export function shownOf(id: string, total: number, first: number): number {
  const asked = shown.get(id);
  if (asked !== undefined) return Math.min(total, asked);
  return total <= first + 2 ? total : first;
}

export function showUpTo(id: string, count: number): void {
  shown.delete(id);
  shown.set(id, count);
  const oldest = shown.keys().next().value;
  if (shown.size > KEPT && oldest !== undefined) shown.delete(oldest);
}

export interface Stretch<T> {
  heading: string | null;
  items: T[];
}

/** The list under its headings: each stands over the ones after it that share it. */
export function stretchesOf<T>(
  items: readonly T[],
  headingOf?: (item: T) => string | null
): Stretch<T>[] {
  const out: Stretch<T>[] = [];
  for (const item of items) {
    const heading = headingOf?.(item) ?? null;
    const last = out.at(-1);
    if (last && last.heading === heading) last.items.push(item);
    else out.push({ heading, items: [item] });
  }
  return out;
}
