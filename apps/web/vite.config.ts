import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';
import {
  type CutWords,
  cutWords,
  lotModule,
  lotsOf,
  makeModule,
} from './scripts/words-by-user';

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

/**
 * The words in modules by who says them; why is in `scripts/words-by-user.ts`.
 * Paraglide's folder stays as it wrote it: its index is answered here instead,
 * with a module for each lot.
 */
const WORDS_INDEX = join(PARAGLIDE_BUILD_OUTDIR, 'messages', '_index.js');
const LOT = '\0words:';
const MAKER = '\0words-make';
let cut: CutWords = { make: '', words: new Map() };
let lots = new Map<string, string[]>();
const wordsByUser: Plugin = {
  name: 'codex:words-by-user',
  apply: 'build',
  buildStart: {
    // Once Paraglide has written them, which it does in the same hook.
    order: 'post',
    sequential: true,
    handler() {
      const written = join(PARAGLIDE_BUILD_OUTDIR, 'messages');
      const index = readFileSync(WORDS_INDEX, 'utf8');
      cut = cutWords(
        [...index.matchAll(/^export \* from '\.\/(.+)';$/gm)].map((found) =>
          readFileSync(join(written, found[1] ?? ''), 'utf8')
        )
      );
      const src = fileURLToPath(new URL('./src', import.meta.url));
      lots = lotsOf(
        cut.words.keys(),
        readdirSync(src, { recursive: true })
          .map(String)
          .filter(
            (file) =>
              /\.(?:svelte|ts|js)$/.test(file) &&
              !/^paraglide\/|\.test\.|\/__tests__\//.test(file)
          )
          .map((file) => [file, readFileSync(join(src, file), 'utf8')] as const)
      );
    },
  },
  resolveId: (id) => (id === MAKER || id.startsWith(LOT) ? id : null),
  load(id) {
    let code: string | null = null;
    if (id === WORDS_INDEX) {
      code = [...lots.keys()]
        .map((lot) => `export * from ${JSON.stringify(LOT + lot)};`)
        .join('\n');
    } else if (id === MAKER) {
      code = makeModule(cut, join(PARAGLIDE_BUILD_OUTDIR, 'runtime.js'));
    } else if (id.startsWith(LOT)) {
      code = lotModule(cut, lots.get(id.slice(LOT.length)) ?? [], MAKER);
    }
    return code === null ? null : { code, moduleSideEffects: false };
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
            // memory at 4 and 6 GB. `wordsByUser` puts them in modules of its own; these are what it reads.
            messageModuleSize: 16,
          }
        : {}),
    }),
    wordsByUser,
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
