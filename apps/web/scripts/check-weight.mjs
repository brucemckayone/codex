#!/usr/bin/env node
/**
 * The code weight check (Org Home part 10.15, Codex-4mxee.10.15).
 *
 * WHAT. After the production build, for each place in the budgets file
 * (`src/lib/perf/budgets.json`, part 10.12), it sums the script and the
 * styles that place's first visit needs, compressed, and fails when one grows
 * past its number:
 *   - `script.perPlaceKb`, `style.perPlaceKb`: each place's own cap;
 *   - `script.sharedKb`: the script every one of those places shares.
 * The owner capped code weight at its size on 2026-12-16 ("Yes, cap it at
 * today"), so this fails on growth; the numbers only get tighter (the budgets
 * test holds that rule, and the owner's countersign for a raise).
 *
 * HOW IT COUNTS. It reads the build's client manifest
 * (`.svelte-kit/output/client/.vite/manifest.json`) and the client route table
 * Kit wrote beside it (`.svelte-kit/generated/client-optimized/app.js`). A
 * place is a path on an org's address (`/watch`), found in the route table
 * under `/_org/[slug]` as Kit's router would (a static segment beats a
 * parameter, a parameter beats a rest). Its first visit needs Kit's two
 * entries (its start and app.js), the root layout (node 0), the route's own
 * layouts, and its page, with everything those import STATICALLY: the files
 * the page lists as modulepreload, all loaded before it starts. A dynamic
 * `import()` is a later read, so it is not counted. Each file counts once, as
 * brotli quality 5 would send it, in kB of 1,024 bytes, rounded to the
 * nearest; styles are the CSS files those chunks list. That is the
 * performance plan's measure (perf/weight-1.html: 499 kB shared, recounted).
 *
 * WHY THE MANIFEST, NOT A BROWSER. A byte count read from the build never
 * flickers, needs no server, and takes seconds, so it blocks on every change.
 * It runs in CI's test job, right after `pnpm build`, with no job of its own.
 *
 * Fails closed: no manifest, a place that names no route, or a budget missing
 * from the file is a failure, never a skip.
 *
 * Exported pieces are pure over the manifest and file reader, so the node:test
 * suite drives them with fixtures; `main()` runs only as the CLI.
 *
 * Usage: node scripts/check-weight.mjs [--json <file>] [--root <apps/web dir>]
 *   --json writes every place's numbers, for tightening the budgets.
 *   --root reads another app's build and budgets (the self-test's fixtures).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { isEntrypoint } from '../../../scripts/checks/is-entrypoint.mjs';

const WEB_ROOT = fileURLToPath(new URL('..', import.meta.url));
/** Where the build and the budgets file are, under an apps/web folder. */
const pathsUnder = (root) => {
  const output = join(root, '.svelte-kit/output/client');
  return {
    output,
    manifest: join(output, '.vite/manifest.json'),
    routeTable: join(root, '.svelte-kit/generated/client-optimized/app.js'),
    budgets: join(root, 'src/lib/perf/budgets.json'),
  };
};

/** Where a place's path lives in the route table: every place is an org's. */
export const ORG_ROUTES = '/_org/[slug]';
export const SCRIPT_BUDGET = 'script.perPlaceKb';
export const STYLE_BUDGET = 'style.perPlaceKb';
export const SHARED_BUDGET = 'script.sharedKb';

const NODE_KEY = (n) => `.svelte-kit/generated/client-optimized/nodes/${n}.js`;
/** Kit's two entries: its start (the client runtime) and the generated app. */
const IS_KIT_ENTRY = (key) =>
  key === '.svelte-kit/generated/client-optimized/app.js' ||
  /(^|\/)@sveltejs\/kit\/src\/runtime\/client\/entry\.js$/.test(key);

/**
 * The route table from the generated app.js: each route id to its page's
 * node and its layouts' nodes, the root layout (0) first, as Kit's client
 * parses it. `~n` marks a node with a server load; a hole is a level with no
 * layout.
 */
export function parseRouteTable(appJs) {
  const start = appJs.indexOf('export const dictionary = {');
  if (start < 0) throw new Error('the route table has no dictionary');
  const open = appJs.indexOf('{', start);
  // Its closing brace is the first one alone on its line (Kit indents it).
  const end = /\n[ \t]*};/.exec(appJs.slice(open));
  if (!end) throw new Error('the route table dictionary is not closed');
  const close = open + end.index + end[0].length - 2;
  // The dictionary is a literal of strings, numbers, `~` and holes; checked to
  // hold nothing else before it is read, so nothing but a literal ever runs.
  const literal = appJs.slice(open, close + 1);
  if (/[^\s\d"{}[\],:~]/.test(literal.replace(/"(?:[^"\\]|\\.)*"/g, '""'))) {
    throw new Error('the route table dictionary holds more than a literal');
  }
  const dictionary = new Function(`return ${literal}`)();
  const node = (n) => (n < 0 ? ~n : n);
  const routes = new Map();
  for (const [id, [leaf, layouts = []]] of Object.entries(dictionary)) {
    routes.set(id, {
      leaf: node(leaf),
      layouts: [0, ...layouts.filter((n) => n !== undefined).map(node)],
    });
  }
  return routes;
}

/** A route id's segments as the URL sees them: groups `(x)` take no segment. */
const urlSegments = (id) =>
  id.split('/').filter((s) => s !== '' && !/^\(.+\)$/.test(s));

/** How one route segment meets one path segment: 3 static, 2 a parameter, 0 no match. An optional one scores 1 and a rest 0 (`matchRoute`). */
function segmentScore(routeSeg, pathSeg) {
  if (!routeSeg.includes('[')) return routeSeg === pathSeg ? 3 : 0;
  const pattern = routeSeg.replace(
    /\[(\.\.\.)?\[?([^\]]+)\]\]?|([^[]+)/g,
    (_, rest, _name, text) =>
      text !== undefined
        ? text.replace(/[.*+?^${}()|\\]/g, '\\$&')
        : rest
          ? '.*'
          : '[^/]+'
  );
  return new RegExp(`^${pattern}$`).test(pathSeg) ? 2 : 0;
}

/**
 * Matches a path's segments against a route's, returning a score per segment
 * (higher is more specific) or null. Supports `[x]`, `[x=matcher]`,
 * `[[optional]]` and `[...rest]`.
 */
function matchRoute(routeSegs, pathSegs) {
  const [r, ...rRest] = routeSegs;
  if (r === undefined) return pathSegs.length === 0 ? [] : null;
  const rest = /^\[\.\.\.[^\]]+\]$/.test(r);
  const optional = /^\[\[[^\]]+\]\]$/.test(r);
  if (rest || optional) {
    const most = rest ? pathSegs.length : Math.min(1, pathSegs.length);
    for (let take = most; take >= 0; take--) {
      const tail = matchRoute(rRest, pathSegs.slice(take));
      if (tail) return [rest ? 0 : 1, ...tail];
    }
    return null;
  }
  const [p, ...pRest] = pathSegs;
  if (p === undefined) return null;
  const score = segmentScore(r, p);
  if (!score) return null;
  const tail = matchRoute(rRest, pRest);
  return tail ? [score, ...tail] : null;
}

/**
 * A route that has ended where the other goes on. Both match, so what is left
 * of the other took nothing (an optional or a rest) and Kit takes the one that
 * ended: `/` over `/[...lost]`. After those two, before a parameter.
 */
const ENDED = 1.5;

const moreSpecific = (a, b) => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? ENDED) - (b[i] ?? ENDED);
    if (d) return d > 0;
  }
  return false;
};

/** The org route a place's path draws, or null when none matches. */
export function resolvePlace(place, routes, prefix = ORG_ROUTES) {
  const pathSegs = place.split('/').filter(Boolean);
  let best = null;
  for (const id of routes.keys()) {
    if (id !== prefix && !id.startsWith(`${prefix}/`)) continue;
    const score = matchRoute(urlSegments(id.slice(prefix.length)), pathSegs);
    if (score && (!best || moreSpecific(score, best.score)))
      best = { id, score };
  }
  return best?.id ?? null;
}

/** Every manifest entry the roots import statically, the roots included. */
export function staticClosure(manifest, roots) {
  const seen = new Set();
  const stack = [...roots];
  while (stack.length) {
    const key = stack.pop();
    if (seen.has(key)) continue;
    if (!manifest[key]) throw new Error(`the manifest has no ${key}`);
    seen.add(key);
    for (const next of manifest[key].imports ?? []) stack.push(next);
  }
  return seen;
}

/** Kit's two entries in this manifest; both must be there. */
export function kitEntries(manifest) {
  const keys = Object.keys(manifest).filter(
    (k) => manifest[k].isEntry && IS_KIT_ENTRY(k)
  );
  if (keys.length !== 2) {
    throw new Error(
      `expected Kit's start and app entries in the manifest, found ${keys.length}`
    );
  }
  return keys;
}

/** The manifest entries a place's first visit needs. */
export function placeClosure(manifest, routes, place) {
  const id = resolvePlace(place, routes);
  if (!id) throw new Error(`${place} names no route under ${ORG_ROUTES}`);
  const { leaf, layouts } = routes.get(id);
  const roots = [...kitEntries(manifest), ...[...layouts, leaf].map(NODE_KEY)];
  return { route: id, keys: staticClosure(manifest, roots) };
}

/** Bytes of a set of entries: script files and their styles, each counted once. */
export function weigh(manifest, keys, sizeOf) {
  const scripts = new Set();
  const styles = new Set();
  for (const key of keys) {
    scripts.add(manifest[key].file);
    for (const css of manifest[key].css ?? []) styles.add(css);
  }
  const sum = (files) => [...files].reduce((n, f) => n + sizeOf(f), 0);
  return {
    script: sum(scripts),
    style: sum(styles),
    scriptFiles: scripts.size,
    styleFiles: styles.size,
  };
}

export const toKb = (bytes) => Math.round(bytes / 1024);

/** A file's size as brotli quality 5 sends it, read once. */
export function brotliSizer(dir) {
  const sizes = new Map();
  return (file) => {
    let n = sizes.get(file);
    if (n === undefined) {
      n = zlib.brotliCompressSync(readFileSync(join(dir, file)), {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 },
      }).length;
      sizes.set(file, n);
    }
    return n;
  };
}

/**
 * Every place's numbers, and the shared script: the files EVERY place's
 * closure holds.
 */
export function measure({ manifest, routes, places, sizeOf }) {
  const rows = {};
  let shared = null;
  for (const place of places) {
    const { route, keys } = placeClosure(manifest, routes, place);
    rows[place] = { route, ...weigh(manifest, keys, sizeOf) };
    shared = shared
      ? new Set([...shared].filter((k) => keys.has(k)))
      : new Set(keys);
  }
  const common = weigh(manifest, shared ?? new Set(), sizeOf);
  return {
    places: rows,
    shared: { script: common.script, scriptFiles: common.scriptFiles },
  };
}

/** What fails, read against the budgets file: one line a failure. */
export function verdict(budgetsFile, measured) {
  const failures = [];
  const budgets = budgetsFile?.budgets ?? {};
  for (const [id, kind] of [
    [SCRIPT_BUDGET, 'script'],
    [STYLE_BUDGET, 'style'],
  ]) {
    const budget = budgets[id];
    if (!budget) {
      failures.push(`${id} is missing from the budgets file`);
      continue;
    }
    for (const [place, cap] of Object.entries(budget.places ?? {})) {
      const row = measured.places[place];
      if (!row) {
        failures.push(`${id}: ${place} was not measured`);
        continue;
      }
      const kb = toKb(row[kind]);
      if (kb > cap)
        failures.push(
          `${id}: ${place} sends ${kb} kB of ${kind}, over its ${cap} kB`
        );
    }
  }
  const shared = budgets[SHARED_BUDGET];
  if (!shared)
    failures.push(`${SHARED_BUDGET} is missing from the budgets file`);
  else if (toKb(measured.shared.script) > shared.limit) {
    failures.push(
      `${SHARED_BUDGET}: every place shares ${toKb(measured.shared.script)} kB of script, over its ${shared.limit} kB`
    );
  }
  return failures;
}

/** The places the budgets name: the per-place script and style caps share one list. */
export function budgetPlaces(budgetsFile) {
  const script = Object.keys(
    budgetsFile?.budgets?.[SCRIPT_BUDGET]?.places ?? {}
  );
  const style = Object.keys(budgetsFile?.budgets?.[STYLE_BUDGET]?.places ?? {});
  return [...new Set([...script, ...style])];
}

function main() {
  const args = process.argv.slice(2);
  const opt = (name) => {
    const at = args.indexOf(`--${name}`);
    return at >= 0 ? args[at + 1] : null;
  };
  const jsonOut = opt('json');
  const paths = pathsUnder(opt('root') ?? WEB_ROOT);
  for (const file of [paths.manifest, paths.routeTable]) {
    if (!existsSync(file)) {
      console.error(
        `Weight check: ${file} is missing. It reads the PRODUCTION build: run \`pnpm --filter web build\` first. Failing closed.`
      );
      process.exit(1);
    }
  }
  const budgetsFile = JSON.parse(readFileSync(paths.budgets, 'utf8'));
  const places = budgetPlaces(budgetsFile);
  if (places.length === 0) {
    console.error(
      'Weight check: the budgets file names no places. Failing closed.'
    );
    process.exit(1);
  }
  const measured = measure({
    manifest: JSON.parse(readFileSync(paths.manifest, 'utf8')),
    routes: parseRouteTable(readFileSync(paths.routeTable, 'utf8')),
    places,
    sizeOf: brotliSizer(paths.output),
  });
  const script = budgetsFile.budgets[SCRIPT_BUDGET]?.places ?? {};
  const style = budgetsFile.budgets[STYLE_BUDGET]?.places ?? {};
  console.log(
    'place                               script (cap)      styles (cap)   files'
  );
  for (const [place, row] of Object.entries(measured.places)) {
    console.log(
      `${place.padEnd(34)} ${String(toKb(row.script)).padStart(4)} kB (${String(script[place] ?? '-').padStart(3)})  ${String(toKb(row.style)).padStart(4)} kB (${String(style[place] ?? '-').padStart(3)})  ${row.scriptFiles} js, ${row.styleFiles} css`
    );
  }
  console.log(
    `shared by every place              ${String(toKb(measured.shared.script)).padStart(4)} kB (${budgetsFile.budgets[SHARED_BUDGET]?.limit ?? '-'})  in ${measured.shared.scriptFiles} files`
  );
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify(measured, null, 1));
  const failures = verdict(budgetsFile, measured);
  if (failures.length > 0) {
    console.error(`\nWeight check: ${failures.length} over its budget:`);
    for (const f of failures) console.error(`  ${f}`);
    console.error(
      "\nA place grew past the weight the owner capped. Find what it now imports statically (a dynamic import() is not counted), or make a later read lazy. Raising a cap needs the owner's countersign (budgets.ts)."
    );
    process.exit(1);
  }
  console.log(
    `\nOK: ${places.length} places within their script and style caps, and the shared script within ${budgetsFile.budgets[SHARED_BUDGET].limit} kB.`
  );
}

if (isEntrypoint(import.meta.url)) main();
