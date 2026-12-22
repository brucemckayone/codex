/**
 * `isUuid` (zod-free, `pure/ids.ts`) takes exactly what zod's uuid pattern
 * and `uuidSchema` take (Codex-4mxee.10.17), so a URL id the browser keeps is
 * one the API would accept, and a zod upgrade that moves the pattern fails
 * here.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { uuidSchema } from '../primitives';
import { isUuid } from '../pure/ids';

const BASE = '0f8fad5b-d9cb-469f-a165-70867728950e';
/** Every character class each position could be tried with. */
const CHARS = [
  '0',
  '1',
  '7',
  '8',
  '9',
  'a',
  'b',
  'f',
  'A',
  'B',
  'F',
  'g',
  'G',
  'z',
  '-',
  ' ',
  '\n',
];

function cases(): string[] {
  const out = [
    BASE,
    BASE.toUpperCase(),
    '00000000-0000-0000-0000-000000000000',
    'ffffffff-ffff-ffff-ffff-ffffffffffff',
    'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF',
    '',
    'x',
    BASE.slice(1),
    `${BASE}0`,
    ` ${BASE}`,
    `${BASE} `,
    `${BASE}\n`,
    BASE.replaceAll('-', ''),
    `{${BASE}}`,
  ];
  // Each position, each character: version and variant digits included.
  for (let i = 0; i < BASE.length; i++) {
    for (const c of CHARS) out.push(BASE.slice(0, i) + c + BASE.slice(i + 1));
  }
  return out;
}

describe('isUuid', () => {
  it("is zod's own uuid pattern and uuidSchema's verdict", () => {
    const zodPattern = z.regexes.uuid();
    const all = cases();
    let taken = 0;
    for (const value of all) {
      const want = zodPattern.test(value);
      expect(isUuid(value), JSON.stringify(value)).toBe(want);
      expect(uuidSchema.safeParse(value).success, JSON.stringify(value)).toBe(
        want
      );
      if (want) taken += 1;
    }
    // Both kinds were tried: ids taken and ids refused.
    expect(taken).toBeGreaterThan(20);
    expect(all.length - taken).toBeGreaterThan(200);
  });
});
