// @vitest-environment node
/**
 * A page's HTML names every script the page needs, so the browser asks for
 * them all at once (Codex-wmfqn). Kit 2 left one out when it reached it first
 * through an `import()`, and the page then asked for it a trip later.
 *
 * The mend is in our Kit patch, taken from Kit 3 as it is there. If this fails
 * after an upgrade to 3, only the file it reads has moved.
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Manifest } from 'vite';
import { describe, expect, it } from 'vitest';

const kit = dirname(
  createRequire(import.meta.url).resolve('@sveltejs/kit/package.json')
);
const { find_deps } = (await import(
  /* @vite-ignore */ pathToFileURL(join(kit, 'src/exports/vite/build/utils.js'))
    .href
)) as {
  find_deps: (
    manifest: Manifest,
    entry: string,
    addDynamicCss: boolean
  ) => { imports: string[] };
};

const chunk = (file: string, more: Partial<Manifest[string]> = {}) => ({
  file: `${file}.js`,
  ...more,
});

describe('the scripts Kit lists for a page', () => {
  it('has one the page needs, though an import() was met first', () => {
    const manifest: Manifest = {
      page: chunk('page', { imports: ['menu', 'card'] }),
      menu: chunk('menu', { dynamicImports: ['picture'] }),
      card: chunk('card', { imports: ['picture'] }),
      picture: chunk('picture', { imports: ['sizes'] }),
      sizes: chunk('sizes'),
    };
    expect(find_deps(manifest, 'page', true).imports.sort()).toEqual([
      'card.js',
      'menu.js',
      'page.js',
      'picture.js',
      'sizes.js',
    ]);
  });

  it('still leaves out one that only an import() asks for', () => {
    const manifest: Manifest = {
      page: chunk('page', { imports: ['menu'], dynamicImports: ['player'] }),
      menu: chunk('menu', { dynamicImports: ['player'] }),
      player: chunk('player', { imports: ['menu'] }),
    };
    expect(find_deps(manifest, 'page', true).imports.sort()).toEqual([
      'menu.js',
      'page.js',
    ]);
  });
});
