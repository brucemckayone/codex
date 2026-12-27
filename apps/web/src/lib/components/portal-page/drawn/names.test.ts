// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { pageFiles, saidIn, shell, weightOf } from './__fixtures__/sheets';

/*
  A page hands its sheet the space's colours as custom properties, and the
  sheet has properties of its own: how wide, how high, how large. One name for
  both is not an error anywhere. The nearer one wins, the paint it was meant
  for is worth nothing, and letters painted with it are not there: so the
  title of "One light" was lost (26 December 2026), its --high a red in one
  place and 42svh in the other.
*/
const LENGTH = /\d(px|r?em|ch|%|[sdl]?v(w|h|min|max))(?![\w-])/;
const GIVEN =
  /style:(--[\w-]+)=\{(?:hex\(|brand\.(?:paper|ink|words|primary|onPrimary)\})/g;
/** What a page gives as a colour: worked out from the brand's, or the brand's own. */
const coloursOf = (part: string) => [
  ...new Set([...part.matchAll(GIVEN)].map(([, name]) => name)),
];
/** Those of these names that a sheet says as a length somewhere. */
const lengthsAmong = (sheet: string, names: readonly string[]) => [
  ...new Set(
    saidIn(sheet)
      .filter(
        ({ property, value }) => names.includes(property) && LENGTH.test(value)
      )
      .map(({ property }) => property)
  ),
];

describe('the names a drawn page gives its colours', () => {
  it('knows a colour that is a length somewhere', () => {
    const names = coloursOf('<div style:--high={hex(colours.high)}>');
    const inside = '.a { &:hover .b { --high: 42svh; } }';
    expect(lengthsAmong(inside, names)).toEqual(['--high']);
    expect(lengthsAmong('.a { --high: var(--words); }', names)).toEqual([]);
  });

  it('is asked of every page that is drawn', () => {
    expect(pageFiles.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        'touch',
        'gathering',
        'around',
        'light',
        'through',
        'between',
      ])
    );
    for (const { part } of pageFiles)
      expect(coloursOf(part).length).toBeGreaterThan(3);
  });

  // The shell's sheet lies under every page, so no page's colour may be one of its lengths either.
  it.each(pageFiles)('are nothing else in its sheet: $name', ({
    part,
    sheet,
  }) => {
    expect(lengthsAmong(`${shell}\n${sheet}`, coloursOf(part))).toEqual([]);
  });
});

describe('the reader of the sheets', () => {
  it('weighs a selector as the browser does', () => {
    expect(weightOf('.dp-x.dp-x.dp-x p')).toBe(301);
    expect(weightOf('.dp.dp .dp-fit')).toBe(300);
    expect(weightOf('.a :is(#b, .c p) > i::after')).toBe(10102);
    expect(weightOf('.a:where(.b.c):not([d]):hover')).toBe(300);
  });

  it('reads what is said inside other rules, and inside @media', () => {
    const said = saidIn(
      '.a.a { /* { */ color: red; & p, .b { font-size: 1em; } @media (min-width: 1px) { &[data-x] { top: 0 } } }'
    );
    expect(
      said.map(({ selector, property }) => `${selector} | ${property}`)
    ).toEqual([
      '.a.a | color',
      '.a.a p | font-size',
      '.a.a .b | font-size',
      '.a.a[data-x] | top',
    ]);
  });
});
