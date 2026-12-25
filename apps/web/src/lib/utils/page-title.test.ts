import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { pageTitle } from './page-title';

/** The pages every space shares, by their folder. */
const AUTH = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../routes/(auth)'
);
const PAGES = readdirSync(AUTH)
  .map((name) => join(AUTH, name, '+page.svelte'))
  .filter((file) => existsSync(file));

describe('pageTitle', () => {
  it('is the page, then whose it is', () => {
    expect(pageTitle('Sign In', { name: 'Marrow' })).toBe('Sign In | Marrow');
    for (const nobody of [null, undefined, {}, { name: '' }, { name: null }]) {
      expect(pageTitle('Sign In', nobody)).toBe('Sign In | Revelations');
    }
  });

  // Every space shares these pages, so a title with a name of its own in it
  // would be the wrong name everywhere but one place.
  it('names every sign-in page by the space whose address it is at', () => {
    expect(PAGES).toHaveLength(5);
    for (const file of PAGES) {
      const titles = readFileSync(file, 'utf8').match(/<title>.*<\/title>/g);
      expect(titles, file).toHaveLength(1);
      expect(titles?.[0], file).toMatch(
        /^<title>\{pageTitle\(m\.\w+\(\), data\.branding\)\}<\/title>$/
      );
    }
  });
});
