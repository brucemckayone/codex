/**
 * `readFront` (zod-free, `pure/front.ts`) against the schema-based read it
 * replaced (Codex-4mxee.10.17): the same output, key for key and in the same
 * order, for every input.
 *
 * The reference below is the old reader, word for word: each settings field
 * read by the LIVE save schema's own rule (`frontSettingsSchema.shape`), so a
 * change to the save schema that the reader does not follow fails here. The
 * server-written picture and poster have no save schema; their rules are
 * copied from the schemas that `readFront` used to apply.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  FRONT_CTAS,
  FRONT_LAYOUTS,
  FRONT_LIMITS,
  FRONT_LOOKS,
  FRONT_POSTER_COLOURS,
  FRONT_SWITCHES,
  type FrontLayoutKey,
  readFront,
  type StoredFront,
} from '../pure/front';
import { frontSettingsSchema } from '../schemas/front';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PICTURE_KEY = new RegExp(`^front/${UUID}/pictures/${UUID}$`);
const pictureSchema = z
  .object({
    key: z.string().regex(PICTURE_KEY),
    w: z.number().int().positive(),
    h: z.number().int().positive(),
  })
  .strict();
const posterSchema = z
  .object({ colours: z.string().regex(FRONT_POSTER_COLOURS) })
  .strict();

const FIELD_RULES: Record<keyof StoredFront, z.ZodType> = {
  ...frontSettingsSchema.shape,
  picture: pictureSchema,
  poster: posterSchema,
};

function referenceReadFront(raw: string | null | undefined): StoredFront {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {};
  }
  const source = parsed as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [field, rule] of Object.entries(FIELD_RULES)) {
    if (field === 'layouts') continue;
    const result = rule.safeParse(source[field]);
    if (result.success && result.data !== undefined) out[field] = result.data;
  }
  if (typeof source.layouts === 'object' && source.layouts !== null) {
    const layouts: Record<string, string> = {};
    for (const [block, value] of Object.entries(source.layouts)) {
      const allowed = FRONT_LAYOUTS[block as FrontLayoutKey] as
        | readonly string[]
        | undefined;
      if (allowed && typeof value === 'string' && allowed.includes(value)) {
        layouts[block] = value;
      }
    }
    if (Object.keys(layouts).length > 0) out.layouts = layouts;
  }
  return out as StoredFront;
}

/** Same result, and the same JSON text (so the same key order). */
function expectSame(raw: string | null | undefined) {
  const want = referenceReadFront(raw);
  const got = readFront(raw);
  expect(got, `readFront(${String(raw).slice(0, 200)})`).toEqual(want);
  expect(JSON.stringify(got)).toBe(JSON.stringify(want));
}

const ORG = '0f8fad5b-d9cb-469f-a165-70867728950e';
const IMG = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const KEY = `front/${ORG}/pictures/${IMG}`;

/** Strings that sit on each words rule's edges: trim, length, markup, controls. */
function wordCases(max: number): unknown[] {
  return [
    '',
    ' ',
    '\t\n',
    'a',
    ' a ',
    ' a ',
    'x'.repeat(max),
    'x'.repeat(max + 1),
    ` ${'x'.repeat(max)} `,
    `${'x'.repeat(max - 1)}é`,
    '🌿'.repeat(Math.floor(max / 2)),
    '🌿'.repeat(Math.floor(max / 2) + 1),
    'a<b',
    'a>b',
    '<b>bold</b>',
    'bell\u0007',
    'line\nbreak',
    ' tab\t',
    "Don't wait",
    'a & b',
    null,
    true,
    0,
    42,
    [],
    ['a'],
    {},
  ];
}

const quote = (o: Record<string, unknown> = {}) => ({
  text: 'It changed how I move.',
  by: 'Sam',
  permission: true,
  ...o,
});

/** Per field: the values worth trying (good, edge and bad). */
const FIELD_CASES: Record<string, unknown[]> = {
  look: [...FRONT_LOOKS, 'World', 'none', '', null, 1, ['world']],
  say: wordCases(FRONT_LIMITS.say),
  line: wordCases(FRONT_LIMITS.line),
  cta: [...FRONT_CTAS, 'Join', '', null, 0],
  ctaWords: wordCases(FRONT_LIMITS.ctaWords),
  pictureAlt: wordCases(FRONT_LIMITS.pictureAlt),
  off: [
    [],
    ['who'],
    ['proof'],
    ['who', 'proof'],
    ['proof', 'who'],
    ['who', 'who'],
    ['who', 'proof', 'who'],
    ['taste'],
    ['who', 1],
    'who',
    null,
    {},
  ],
  note: [
    [],
    ['One.'],
    [' One. ', ' Two. '],
    ['One.', 'Two.', 'Three.'],
    ['x'.repeat(FRONT_LIMITS.notePara)],
    ['x'.repeat(FRONT_LIMITS.notePara + 1)],
    [''],
    ['<i>'],
    ['ok', 5],
    'One.',
    null,
  ],
  quotes: [
    [],
    [quote()],
    [quote(), quote({ by: ' Ana ' }), quote({ text: ' Yes. ' })],
    [quote(), quote(), quote(), quote()],
    [quote({ permission: false })],
    [quote({ permission: 'true' })],
    [quote({ text: '' })],
    [quote({ text: '   ' })],
    [quote({ by: 'x'.repeat(FRONT_LIMITS.quoteBy + 1) })],
    [quote({ text: 'x'.repeat(FRONT_LIMITS.quote) })],
    [quote({ extra: 1 })],
    [{ text: 'a', by: 'b' }],
    [quote(), 'nope'],
    [null],
    quote(),
    null,
  ],
  picture: [
    { key: KEY, w: 1200, h: 800 },
    { key: KEY, w: 1, h: 1 },
    { key: KEY, w: 0, h: 800 },
    { key: KEY, w: -5, h: 800 },
    { key: KEY, w: 1.5, h: 800 },
    { key: KEY, w: 2 ** 53, h: 800 },
    { key: KEY, w: '1200', h: 800 },
    { key: KEY, w: 1200 },
    { key: KEY, w: 1200, h: 800, extra: true },
    { key: `front/${ORG}/posters/${IMG}`, w: 1, h: 1 },
    { key: `${KEY}/`, w: 1, h: 1 },
    { key: KEY.toUpperCase(), w: 1, h: 1 },
    [],
    null,
    KEY,
  ],
  poster: [
    { colours: '0123456789abcdef' },
    { colours: '0123456789ABCDEF' },
    { colours: '0123456789abcde' },
    { colours: '0123456789abcdef0' },
    { colours: '0123456789abcdef', extra: 1 },
    {},
    { colours: 1 },
    null,
    '0123456789abcdef',
  ],
  layouts: [
    { top: 'centre', media: 'none', close: 'plain' },
    { top: 'nowhere' },
    { top: 1 },
    { nonsense: 'centre' },
    {},
    ['centre'],
    'centre',
    null,
  ],
};

describe('readFront matches the schema-based read', () => {
  it('reads nothing, non-JSON and non-objects as {}', () => {
    for (const raw of [
      undefined,
      null,
      '',
      'not json',
      '{',
      'null',
      '[]',
      '[{"look":"world"}]',
      '"world"',
      '1',
      'true',
    ]) {
      expectSame(raw);
    }
  });

  it('keeps or drops each field exactly as its save rule does', () => {
    let tried = 0;
    for (const [field, values] of Object.entries(FIELD_CASES)) {
      for (const value of values) {
        expectSame(JSON.stringify({ [field]: value }));
        tried += 1;
      }
    }
    expect(tried).toBeGreaterThan(150);
  });

  it('treats numbers JSON cannot write as zod does (1e309, -0)', () => {
    for (const n of [
      '1e309',
      '-1e309',
      '-0',
      '1e2',
      '1.0',
      '9007199254740993',
    ]) {
      expectSame(`{"picture":{"key":"${KEY}","w":${n},"h":10}}`);
    }
  });

  it('keeps the good fields of a mixed value, in the schema order', () => {
    expectSame(
      JSON.stringify({
        poster: { colours: '0123456789abcdef' },
        layouts: { top: 'side', who: 'letter' },
        quotes: [quote()],
        say: '  Move well  ',
        look: 'letter',
        cta: 'own',
        ctaWords: 'x'.repeat(FRONT_LIMITS.ctaWords + 1),
        unknown: 'ignored',
        picture: { key: KEY, w: 10, h: 10 },
      })
    );
  });

  it('agrees on a seeded fuzz of whole values', () => {
    // mulberry32: the same 3,000 values on every run.
    let seed = 0x10_17;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T>(list: readonly T[]): T =>
      list[Math.floor(random() * list.length)] as T;
    const fields = Object.keys(FIELD_CASES);
    const blocks = Object.keys(FRONT_LAYOUTS) as FrontLayoutKey[];
    for (let i = 0; i < 3000; i++) {
      const value: Record<string, unknown> = {};
      for (const field of fields) {
        if (random() < 0.5) value[field] = pick(FIELD_CASES[field] ?? []);
      }
      if (random() < 0.4) {
        const layouts: Record<string, unknown> = {};
        for (const block of blocks) {
          if (random() < 0.4) {
            layouts[block] =
              random() < 0.8 ? pick(FRONT_LAYOUTS[block]) : pick(['', 'x', 3]);
          }
        }
        value.layouts = layouts;
      }
      if (random() < 0.1)
        value.off = [pick(FRONT_SWITCHES), pick(FRONT_SWITCHES)];
      if (random() < 0.1) value[`extra${i % 3}`] = i;
      expectSame(JSON.stringify(value));
    }
  });
});
