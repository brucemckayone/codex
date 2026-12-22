// Side-effect module: disables Zod 4's JIT object-parser fast-path.
//
// Zod 4 generates a parser function via `new Function(...)` for object
// schemas to speed up validation. To feature-detect whether the runtime
// allows that, it runs a one-shot probe (`new Function("")`) the first time
// any object schema is BUILT (`z.object()`). Under the web app's
// `script-src` CSP — which does NOT include `'unsafe-eval'` (see
// apps/web/svelte.config.js) — the probe is blocked and the browser reports
// a CSP violation. Zod's own try/catch swallows the error and falls back to
// the interpreted path, so behaviour is unaffected, but the report is noisy
// and alarming.
//
// Setting `jitless: true` short-circuits `jit && allowsEval.value` at every
// schema instantiation, so the probe is never accessed and no violation is
// reported. The interpreted path is what the browser ends up using anyway
// under the CSP; on Workers zod skips the probe itself (it reads
// `navigator.userAgent`), so this changes nothing there.
//
// MUST be the first import of `src/index.ts` (Codex-4mxee.10.17): ESM
// evaluates each import's graph depth-first in source order, so this runs
// before any schema module of the barrel builds a schema. Browser code
// reaches zod only through the barrel (`check:weight-boundaries`, rule
// `client-zod`), so the setting is in place before any schema exists there.
// It used to live in apps/web's root layout, which loads AFTER the client
// hooks, so a schema built at hook load (the client log's) ran the probe
// first, and every page reported the violation.
import { z } from 'zod';

z.config({ jitless: true });
