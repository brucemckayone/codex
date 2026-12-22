#!/usr/bin/env node
/**
 * The code weight boundaries (Org Home part 10.15, Codex-4mxee.10.15).
 *
 * The weight check (`check-weight.mjs`) catches a place growing; these rules
 * stop the three known causes of it at the source, so a cut stays cut
 * (perf/weight-1.html, section 4, "The public import boundary"):
 *
 *   layout-page         A layout may not statically import a page. A layout
 *                       loads on every place under it, so a page it imports
 *                       ships to all of them: the org frame's static import of
 *                       the piece page (for the phone's peek) put 40 to 100 kB
 *                       on every place. Read it with `import()` when needed.
 *   layout-collections  A layout may not statically import `$lib/collections`
 *                       (TanStack DB, the stores, progress sync). The pages
 *                       that draw live queries import them themselves; a
 *                       layout reads them with `import()` when a version moves
 *                       or someone is signed in.
 *   dynamic-messages    No dynamic read of the messages namespace
 *                       (`m[key]`, `m as Record<…>`, `...m`, `Object.keys(m)`,
 *                       or `m` kept as a value). The bundler can then not
 *                       tell which messages are used and keeps all 5,241 of
 *                       them: call each message by name.
 *   client-zod          Browser code may not statically take a value from
 *                       `zod` or from the `@codex/validation` barrel (part
 *                       10.17): the barrel builds every schema when it loads,
 *                       so one helper from it put zod and every schema (33 kB)
 *                       on every place. Helpers come from
 *                       `@codex/validation/pure`; a type-only import is fine.
 *                       The few files that really parse are named, each with
 *                       its reason, in CLIENT_ZOD_SITES, and a named file that
 *                       no longer takes a schema fails too, so the list
 *                       cannot outlive its reasons. "Browser code" is every
 *                       shipped file under `src` but `lib/server/`,
 *                       `*.server.*`, `*.remote.*` and `+server.*`.
 *
 * "Layout" is a `+layout.svelte`, `+layout.ts` or `+layout.js` under
 * `src/routes` (a `+layout.server.*` never ships to the browser). A static
 * import is an `import … from '…'`, a bare `import '…'` or an
 * `export … from '…'`; an `import type` (or one whose every name is a type)
 * and a dynamic `import('…')` are not. Comments are not code.
 *
 * Exported (`collectViolations`) so the node:test suite can point the scan
 * at fixture trees; `main()` runs only as the CLI.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isEntrypoint } from '../../../scripts/checks/is-entrypoint.mjs';

const SRC = fileURLToPath(new URL('../src', import.meta.url));

const LAYOUT_FILE = /^\+layout\.(svelte|ts|js)$/;
const SOURCE_FILE = /\.(svelte|ts|js)$/;
/** Never ship, or are generated: not scanned for message reads. */
const NOT_SHIPPED = /(\.test\.|\.spec\.|\.stories\.svelte$)/;
const SKIPPED_DIRS = new Set([
  'node_modules',
  'paraglide',
  '__tests__',
  '__fixtures__',
]);

/**
 * The browser files that may take a schema from the barrel (rule
 * `client-zod`), each with why. Paths are under `src`.
 */
export const CLIENT_ZOD_SITES = {
  'lib/client/media-status.svelte.ts':
    "the studio's live media status checks every message its socket receives",
  'lib/components/studio/content-form/SlugField.svelte':
    'the studio checks a slug as it is typed, with the save rule',
  'lib/front/front-editor.ts':
    "the studio's brand editor checks the Front's settings with the save rule",
  'lib/onboarding/onboarding-flow.ts':
    'imported only by server loads (become-creator, the creator studio layout)',
  'routes/_creators/[username]/creator-handle.ts':
    "imported only by server loads (the creator pages' +page.server.ts)",
};

/** Server-only by path (a `/`-separated path under `src`): never shipped. */
const SERVER_ONLY = (path) =>
  path.startsWith('lib/server/') ||
  /\.(server|remote)\.(ts|js)$/.test(path) ||
  /(^|\/)\+server\.(ts|js)$/.test(path);

/** A module path that loads zod or every schema: zod itself, or the barrel. */
const LOADS_ZOD = (path) =>
  path === 'zod' || path.startsWith('zod/') || path === '@codex/validation';

/** Comments blanked to spaces, so offsets (and line numbers) stay true. */
function withoutComments(text) {
  const blank = (c) => c.replace(/[^\n]/g, ' ');
  return text
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(
      /(^|[^:\\'"`])\/\/[^\n]*/g,
      (all, lead) => lead + blank(all.slice(lead.length))
    );
}

const lineAt = (text, index) => text.slice(0, index).split('\n').length;

/**
 * Every static import's module path in a file, with its line: `import … from`,
 * a bare `import '…'`, and `export … from`. Type-only imports are left out.
 */
export function staticImports(text) {
  const code = withoutComments(text);
  const out = [];
  const re =
    /(?:^|[;\n{}])\s*(import|export)\s+(?:(type)\s+)?(?:([^'";]*?)\s+from\s+)?(['"])([^'"\n]+)\4/g;
  for (const m of code.matchAll(re)) {
    const [, kind, typeOnly, clause, , path] = m;
    if (typeOnly) continue;
    if (kind === 'export' && clause === undefined) continue;
    // `import { type A, type B } from` imports nothing at run time.
    if (clause && /^\{[^}]*\}$/.test(clause.trim())) {
      const names = clause
        .trim()
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (names.length > 0 && names.every((n) => /^type\s/.test(n))) continue;
    }
    const at = m.index + m[0].indexOf(kind);
    out.push({ path, line: lineAt(code, at) });
  }
  return out;
}

/** Whether a module path names a page: `+page.svelte`, `+page.ts`, `+page.js`. */
const isPage = (path) => /(^|\/)\+page(\.[a-z]+)*$/.test(path);

/** Whether a module path, from `file`, lands in `src/lib/collections`. */
function isCollections(path, file, srcRoot) {
  if (path === '$lib/collections' || path.startsWith('$lib/collections/'))
    return true;
  if (!path.startsWith('.')) return false;
  const target = resolve(dirname(file), path);
  const dir = join(srcRoot, 'lib', 'collections');
  return target === dir || target.startsWith(dir + sep);
}

/**
 * Dynamic reads of the messages namespace in a file: the namespace's name
 * from its `import * as X from '$paraglide/messages'`, then any use of X but
 * a member read by name (`X.key`).
 */
export function dynamicMessageReads(text) {
  const code = withoutComments(text);
  const ns = code.match(
    /import\s+\*\s+as\s+([\w$]+)\s+from\s+['"]\$paraglide\/messages(?:\.js)?['"]/
  );
  if (!ns) return [];
  const X = ns[1].replace(/\$/g, '\\$');
  const name = `(?<![\\w$.])${X}(?![\\w$])`;
  const patterns = [
    new RegExp(`${name}\\s*\\[`, 'g'), // m[key]
    new RegExp(`${name}\\s+as\\b`, 'g'), // m as Record<…>
    new RegExp(`\\.\\.\\.\\s*${X}(?![\\w$])`, 'g'), // ...m
    new RegExp(`Object\\.\\w+\\(\\s*${name}\\s*[,)]`, 'g'), // Object.keys(m)
    // m kept as a value: `const all = m;`, `{ words: m }` (an arrow's `=>` is not an `=`)
    new RegExp(`(?:(?<![=!<>])=|:)\\s*${name}\\s*[;,)\\n}]`, 'g'),
  ];
  const out = [];
  for (const re of patterns) {
    for (const m of code.matchAll(re))
      out.push({ line: lineAt(code, m.index), text: m[0].trim() });
  }
  return out.sort((a, b) => a.line - b.line);
}

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (!SKIPPED_DIRS.has(entry)) walk(full, files);
    } else if (SOURCE_FILE.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

/**
 * Every violation under `srcRoot` (`apps/web/src` by default). `zodSites`
 * is the `client-zod` list (`CLIENT_ZOD_SITES` by default; the self-test
 * passes its own).
 */
export function collectViolations({
  srcRoot = SRC,
  zodSites = CLIENT_ZOD_SITES,
} = {}) {
  const routes = join(srcRoot, 'routes');
  if (!existsSync(routes)) throw new Error(`no routes folder at ${routes}`);
  const violations = [];
  const files = walk(srcRoot);
  const zodSitesSeen = new Set();
  for (const file of files) {
    const rel = relative(srcRoot, file);
    const text = readFileSync(file, 'utf8');
    const base = file.slice(file.lastIndexOf(sep) + 1);
    if (LAYOUT_FILE.test(base) && file.startsWith(routes + sep)) {
      for (const { path, line } of staticImports(text)) {
        if (isPage(path))
          violations.push({ rule: 'layout-page', file: rel, line, text: path });
        else if (isCollections(path, file, srcRoot)) {
          violations.push({
            rule: 'layout-collections',
            file: rel,
            line,
            text: path,
          });
        }
      }
    }
    if (!NOT_SHIPPED.test(base)) {
      for (const { line, text: what } of dynamicMessageReads(text)) {
        violations.push({
          rule: 'dynamic-messages',
          file: rel,
          line,
          text: what,
        });
      }
    }
    const posix = rel.split(sep).join('/');
    if (!NOT_SHIPPED.test(base) && !SERVER_ONLY(posix)) {
      const zod = staticImports(text).filter(({ path }) => LOADS_ZOD(path));
      if (Object.hasOwn(zodSites, posix)) {
        if (zod.length > 0) zodSitesSeen.add(posix);
      } else {
        for (const { path, line } of zod) {
          violations.push({ rule: 'client-zod', file: rel, line, text: path });
        }
      }
    }
  }
  for (const site of Object.keys(zodSites)) {
    if (zodSitesSeen.has(site)) continue;
    violations.push({
      rule: 'client-zod-stale',
      file: site,
      line: 0,
      text: 'named in CLIENT_ZOD_SITES but takes no schema (or is gone)',
    });
  }
  return { violations, filesScanned: files.length };
}

const HOW = {
  'layout-page':
    'a layout loads on every place under it: read the page with import() when it is needed',
  'layout-collections':
    'a layout loads on every place under it: read $lib/collections with import() when it is needed',
  'dynamic-messages':
    'a dynamic read keeps every message in the bundle: call each message by name (m.key())',
  'client-zod':
    'the barrel builds every schema as it loads: take helpers from @codex/validation/pure, or name a file that really parses in CLIENT_ZOD_SITES with its reason',
  'client-zod-stale':
    'remove it from CLIENT_ZOD_SITES: the list names only files that parse',
};

function main() {
  const { violations, filesScanned } = collectViolations();
  if (filesScanned === 0) {
    console.error(
      'Weight boundaries scanned 0 files: the scan root is misconfigured. Failing closed.'
    );
    process.exit(1);
  }
  if (violations.length > 0) {
    console.error('Code weight boundary violation(s):\n');
    for (const v of violations)
      console.error(
        `${v.file}:${v.line}: [${v.rule}] ${v.text}\n    ${HOW[v.rule]}`
      );
    console.error(`\n${violations.length} violation(s).`);
    process.exit(1);
  }
  console.log(
    `OK: no layout imports a page or $lib/collections, no file reads the messages dynamically, and no browser file takes zod or the validation barrel but the ${Object.keys(CLIENT_ZOD_SITES).length} named (${filesScanned} files).`
  );
}

if (isEntrypoint(import.meta.url)) main();
