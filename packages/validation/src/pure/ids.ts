/**
 * The id check browser code needs without loading a schema
 * (Codex-4mxee.10.17): a filter's `?item=` in a URL is only worth a request
 * when `uuidSchema` (`primitives.ts`) would take it.
 *
 * The pattern is zod's own (zod 4.3.6, `z.regexes.uuid()`, which
 * `z.string().uuid()` checks): versions 1 to 8 with the RFC variant, and the
 * nil and max ids. `__tests__/ids.test.ts` holds it to zod's and to
 * `uuidSchema`, so a zod upgrade that moves the pattern fails there.
 */
const UUID =
  /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;

/** Whether `value` is an id `uuidSchema` takes. */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}
