import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

// The unit tests' settings, on top of the app's own Vite config (vite.config.ts), as vitest's docs
// merge them. A separate file because vitest 4 types its config with its own Vite 7, and the app's
// plugins are typed with the Vite 6 it builds with (Codex-4mxee.10.16).
export default defineConfig((env) =>
  mergeConfig(viteConfig(env), {
    test: {
      include: ['src/**/*.test.ts', 'src/**/*.svelte.test.ts'], // Only unit tests, not Playwright .spec.ts files
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/tests/setup.ts'],
      testTimeout: 15000,
    },
    // Tell Vitest to use the `browser` entry points in `package.json` files,
    // even though it's running in Node. This is required for Svelte 5 runes
    // to work properly in @testing-library/svelte.
    resolve: {
      conditions: ['browser'],
    },
  })
);
