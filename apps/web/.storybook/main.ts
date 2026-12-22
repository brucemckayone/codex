import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import type { StorybookConfig } from '@storybook/sveltekit';
import type { Plugin } from 'vite';

const require = createRequire(import.meta.url);

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(js|ts|svelte)'],
  framework: getAbsolutePath('@storybook/sveltekit'),
  addons: [
    getAbsolutePath('@storybook/addon-essentials'),
    getAbsolutePath('@storybook/addon-a11y'),
    getAbsolutePath('@storybook/addon-svelte-csf'),
    getAbsolutePath('@storybook/addon-interactions'),
  ],
  viteFinal: (vite) => ({
    ...vite,
    plugins: [remoteFunctionStubs(), ...(vite.plugins ?? [])],
  }),
};

export default config;

function getAbsolutePath(value: string): string {
  return dirname(require.resolve(`${value}/package.json`));
}

const REMOTE_FILE = /\.remote\.(ts|js)$/;
const REMOTE_IMPORT = /\.remote(\.(ts|js))?$/;
const STUB = '\0storybook-remote-stub:';
// Not a `.remote.*` id, or SvelteKit's remote plugin would empty it again.
const STUB_END = '.stub.js';

/**
 * A remote module's functions, by name, as stubs. Storybook builds the
 * client alone, and SvelteKit learns a remote module's exports only from
 * the server build (or a dev server), so here it emits each one empty and
 * a component importing a remote function by name fails the build. A stub
 * throws if a story calls it: remote functions run on the server.
 */
function remoteFunctionStubs(): Plugin {
  return {
    name: 'storybook-remote-function-stubs',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (source.startsWith(STUB) || !REMOTE_IMPORT.test(source)) return null;
      const resolved = await this.resolve(source, importer, {
        ...options,
        skipSelf: true,
      });
      if (!resolved || !REMOTE_FILE.test(resolved.id)) return null;
      return `${STUB}${resolved.id}${STUB_END}`;
    },
    load(id) {
      if (!id.startsWith(STUB)) return null;
      const file = id.slice(STUB.length, -STUB_END.length);
      this.addWatchFile(file);
      const names = remoteExports(readFileSync(file, 'utf8'));
      return [
        'const stub = (name) => () => {',
        "  throw new Error(name + ' is a remote function: it runs on the server, not in Storybook');",
        '};',
        ...names.map((name) => `export const ${name} = stub('${name}');`),
      ].join('\n');
    },
  };
}

/** The names a remote module exports: its functions, and those it hands on. */
function remoteExports(source: string): string[] {
  const names = new Set<string>();
  for (const [, name] of source.matchAll(/^export\s+const\s+(\w+)\s*=/gm)) {
    if (name) names.add(name);
  }
  for (const [, list] of source.matchAll(/^export\s*\{([^}]*)\}\s*from\b/gm)) {
    for (const part of list?.split(',') ?? []) {
      const name = part
        .trim()
        .split(/\s+as\s+/)
        .pop();
      if (name) names.add(name);
    }
  }
  return [...names];
}
