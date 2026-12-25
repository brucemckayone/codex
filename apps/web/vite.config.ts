import { fileURLToPath } from 'node:url';
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';

// Vite's own defineConfig, not vitest/config's: the app builds with Vite 6, while vitest 4 types
// its config with its own Vite 7, whose Plugin type the app's plugins do not fit. Vitest's settings
// are in vitest.config.ts, which merges this file (Codex-4mxee.10.16).

/**
 * Where `vite build` compiles the words (Codex-4mxee.10.16): small message modules, so a place
 * bundles only the messages it calls. Its own folder, never src/paraglide, because a build that
 * rewrote the folder a running `vite dev` reads would hand that dev server ~5,300 files a page.
 * Dev, vitest and the CLI write src/paraglide (project.inlang/paraglide.config.js).
 */
const PARAGLIDE_BUILD_OUTDIR = fileURLToPath(
  new URL('./.svelte-kit/paraglide', import.meta.url)
);

/**
 * Shorter lists of names. Beside every `import()` Vite writes down all the
 * scripts its target needs, to ask for them at once, the ones the asking file
 * has loaded itself included. Those are left out here: 273 names in the org
 * layout alone, on every page of every space. Only a hint is dropped: an
 * import finds its files with or without it, and styles are not in this list.
 */
const loadedWith = new Map<string, Set<string>>();
const preloadLists: Plugin = {
  name: 'codex:preload-lists',
  apply: 'build',
  generateBundle: {
    order: 'pre',
    handler(_, bundle) {
      loadedWith.clear();
      for (const file of Object.keys(bundle)) {
        const own = new Set<string>();
        const todo = [file];
        for (let next = todo.pop(); next; next = todo.pop()) {
          const chunk = bundle[next];
          if (own.has(next) || chunk?.type !== 'chunk') continue;
          own.add(next);
          todo.push(...chunk.imports);
        }
        loadedWith.set(file, own);
      }
    },
  },
};

export default defineConfig(({ command }) => ({
  plugins: [
    preloadLists,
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
    // In a build, `$paraglide` resolves to the build's own words.
    {
      name: 'codex:paraglide-build-outdir',
      apply: 'build',
      // A plugin, not resolve.alias: Vite puts a later config's aliases FIRST and the first match wins, so kit.alias's $paraglide beats resolve.alias; this hook runs after Kit's, so it wins.
      config: () => ({
        resolve: {
          alias: [{ find: '$paraglide', replacement: PARAGLIDE_BUILD_OUTDIR }],
        },
      }),
    },
  ],
  build: {
    modulePreload: {
      resolveDependencies: (_, names, { hostId }) =>
        names.filter((name) => !loadedWith.get(hostId)?.has(name)),
    },
    rollupOptions: {
      // Built files are named by a hash alone. The default alphabet has `-` and
      // `_`, so a name can spell what a firewall blocks: on 2026-12-22 one came
      // out as `_yzvGwp-.js`, the zone's rule against `wp-` answered it 403, and
      // the studio's Content and Media pages could not open. Letters and digits
      // only, a hash never holds a `-`.
      output: { hashCharacters: 'base36' },
    },
  },
  server: {
    // Bind to 0.0.0.0 so lvh.me and nip.io (LAN wildcard DNS) can reach the server.
    host: true,
    // Allow lvh.me and nip.io plus all subdomains for local dev.
    // lvh.me resolves to 127.0.0.1, nip.io resolves to the embedded LAN IP.
    // Both support cross-subdomain cookie sharing (unlike localhost per RFC 6761).
    allowedHosts: ['.lvh.me', '.nip.io'],
  },
}));
