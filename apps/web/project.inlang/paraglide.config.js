// Paraglide's compiler options, read by BOTH the CLI (`paraglide-js compile`, in CI and the gates)
// and the Vite plugin; an option the plugin passes itself wins (Codex-4mxee.10.16).
//
// - `outputStructure: 'locale-modules'` is the ONE layout every compile writes into src/paraglide:
//   the CLI, `vite dev` and vitest. The CLI's own default is one module per message; written under
//   a running dev server, that makes the browser fetch all ~5,300 message files on every page.
//   Only `vite build` uses one module per message, in its own folder (vite.config.ts).
// - `strategy: ['baseLocale']`: one language, so every message resolves to it on the server and the
//   client with no middleware, and the runtime's cookie and URL code is left out.
// - `isServer` is the Vite plugin's own expression, so the CLI writes the same bytes as `vite dev`
//   and a gate's compile beside a running dev server changes nothing.
// - `isDevelopment` is NOT set here: a value here would beat the Vite plugin's own "false" in a
//   production build and ship the development diagnostics.
export default {
  outdir: './src/paraglide',
  outputStructure: 'locale-modules',
  strategy: ['baseLocale'],
  emitTsDeclarations: true,
  isServer: "import.meta.env?.SSR ?? typeof window === 'undefined'",
};
