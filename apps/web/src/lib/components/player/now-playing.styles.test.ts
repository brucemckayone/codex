// @vitest-environment node
/**
 * The phone dock's row (NowPlaying, `slot`), in what jsdom cannot see: it
 * applies no component style, so these read the stylesheet's text.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(
  new URL('./NowPlaying.svelte', import.meta.url),
  'utf8'
);
const css = source
  .slice(source.indexOf('<style>'), source.indexOf('</style>'))
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ');

describe('the dock’s row on a phone', () => {
  it('on a very small one gives the time’s room to the title', () => {
    // The row is what is measured, not the screen: the dock is narrower.
    expect(css).toMatch(/\.np--slot \{ container-type: inline-size; \}/);
    expect(css).toMatch(
      /@container \(max-width: 19\.5rem\) \{ \.np__time \{ display: none; \} \}/
    );
  });

  it('gives each press a whole finger, past the 40px that are seen', () => {
    const past = String.raw`calc\(\(100% - max\(100%, var\(--tap-target-min\)\)\) / 2\)`;
    expect(css).toMatch(
      new RegExp(`\\.np--slot \\.np__btn::after \\{ inset: ${past}; \\}`)
    );
    expect(css).toMatch(
      new RegExp(
        `\\.np--slot :is\\(\\.np__btn, \\.np__words\\)::after \\{ content: ''; position: absolute; inset: ${past} 0; \\}`
      )
    );
  });
});
