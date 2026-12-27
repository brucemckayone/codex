import * as m from '$paraglide/messages';

/**
 * "A, B and C". In a file of its own because every page carries the line about
 * a payment that is due (`payment-due.ts`), and it is all that line needs:
 * taken from `plan.ts`, it brought every word of Your membership along.
 */
export function andList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return m.list_and({
    a: items.slice(0, -1).join(', '),
    b: items[items.length - 1] ?? '',
  });
}
