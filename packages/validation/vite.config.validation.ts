import { createPackageConfig } from '../../config/vite/package.config';

export default createPackageConfig({
  packageName: 'validation',
  // Two entries: the barrel (every schema), and `pure`, what loads no zod,
  // which browser code takes so a page that only needs a helper never loads
  // a schema (Codex-4mxee.10.17). The barrel re-exports `pure`. Built to
  // `dist/pure/index.js`, beside its declarations: a `dist/pure.js` shadows
  // the `dist/pure/` folder for a consumer with `allowJs` (the web app), whose
  // TypeScript then read the barrel's `export * from './pure'` as that file.
  entry: { index: 'src/index.ts', 'pure/index': 'src/pure/index.ts' },
  // Bundled by each worker's wrangler, not here: this build bundled
  // isomorphic-dompurify's browser copy, which cannot run on Workers
  // (Codex-kcr87).
  additionalExternals: ['sanitize-html', /^svgo(\/|$)/],
});
