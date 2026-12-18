import { fileURLToPath } from 'node:url';
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { sveltekit } from '@sveltejs/kit/vite';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Where `vite build` compiles the words (Codex-4mxee.10.16): small message modules, so a place
 * bundles only the messages it calls. Its own folder, never src/paraglide, because a build that
 * rewrote the folder a running `vite dev` reads would hand that dev server ~5,300 files a page.
 * Dev, vitest and the CLI write src/paraglide (project.inlang/paraglide.config.js).
 */
const PARAGLIDE_BUILD_OUTDIR = fileURLToPath(
  new URL('./.svelte-kit/paraglide', import.meta.url)
);

/** In a build, `$paraglide` resolves to the build's own words. */
const paraglideBuildAlias: Plugin = {
  name: 'codex:paraglide-build-outdir',
  apply: 'build',
  // A plugin, not resolve.alias: Vite puts a later config's aliases FIRST and the first match wins, so kit.alias's $paraglide beats resolve.alias; this hook runs after Kit's, so it wins.
  config: () => ({
    resolve: {
      alias: [{ find: '$paraglide', replacement: PARAGLIDE_BUILD_OUTDIR }],
    },
  }),
};

export default defineConfig(({ command }) => ({
  plugins: [
    sveltekit(),
    paraglideVitePlugin({
      project: './project.inlang',
      ...(command === 'build'
        ? {
            outdir: PARAGLIDE_BUILD_OUTDIR,
            outputStructure: 'message-modules' as const,
            // 16 messages a module (332 modules): one a module (5,274) ran the client build out of
            // memory at 4 and 6 GB. Rollup still drops each unused message inside a module.
            messageModuleSize: 16,
          }
        : {}),
    }),
    paraglideBuildAlias,
  ],
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.svelte.test.ts'], // Only unit tests, not Playwright .spec.ts files
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/tests/setup.ts'],
    testTimeout: 15000,
  },
  server: {
    // Bind to 0.0.0.0 so lvh.me and nip.io (LAN wildcard DNS) can reach the server.
    host: true,
    // Allow lvh.me and nip.io plus all subdomains for local dev.
    // lvh.me resolves to 127.0.0.1, nip.io resolves to the embedded LAN IP.
    // Both support cross-subdomain cookie sharing (unlike localhost per RFC 6761).
    allowedHosts: ['.lvh.me', '.nip.io'],
  },
  // Tell Vitest to use the `browser` entry points in `package.json` files,
  // even though it's running in Node. This is required for Svelte 5 runes
  // to work properly in @testing-library/svelte.
  resolve: process.env.VITEST
    ? {
        conditions: ['browser'],
      }
    : undefined,
}));
