#!/usr/bin/env node
/**
 * The loader rule (Org Home part 10.14, Codex-4mxee.10.14): a place under the
 * org sends its frame first, and asks the workers no more than its cap.
 *
 * WHY. The performance session (perf/browser.html, 2026-12-16) found that
 * `/topics/<slug>` and `/new` sent NOTHING until every part was ready (the
 * page was complete 1 ms after its first byte, 3 runs of 3), while the other
 * places sent a frame first and streamed the rest. CLAUDE.md's Shell +
 * Stream rule says it: await what the first paint draws, stream the rest.
 * Part 10.10 moved those places to the browser's copy (no server load); this
 * keeps every server load still under the org honest.
 *
 * WHAT IT READS. Every `+page.server.ts` and `+layout.server.ts` under
 * `src/routes/_org/[slug]/`, the studio excluded (its loads are its own).
 * Text only, parsed with TypeScript's parser (no type checker), so it runs in
 * a second or two on every change.
 *
 *   frame-first  A load that waits on more than one read before it answers
 *                must stream at least one part. "Waits on" counts each
 *                `await` in the load's own body (an `await Promise.all([…])`
 *                counts each of its reads) and a returned call (SvelteKit
 *                awaits a returned promise); when the load awaits or returns a
 *                helper of its own module or one it imports, the helper's own
 *                awaits are counted in its place, one level down. The org read
 *                every place makes first (`readPlace`, `readPlaceOrg`,
 *                `parent()`) is not counted. "Streams" is a part of the answer
 *                that is a promise left unawaited: a call to
 *                `settle`/`settled`/`start`, a `.then`/`.catch`/`.finally`
 *                chain, a `Promise.*` call, or a name bound to one, at any
 *                depth of the returned object. One awaited read is allowed: a
 *                page whose one read IS the page (a list, a verification) has
 *                no shell to send first. A static count: a part streamed that
 *                settles before the awaited reads is still inlined at run
 *                time, which only the browser measure sees.
 *   calls        A load names at most its place's cap of distinct worker
 *                reads (`workerCalls.perPlace.places` in
 *                `src/lib/perf/budgets.json`, and never over that budget's
 *                limit). A read is an `<api>.<group>.<read>(` call or a
 *                `$lib/remote` function, in the load or any function it calls
 *                or passes on, followed through the app's own modules (the
 *                per-request memo excepted: it re-wraps the api's reads). It
 *                counts the reads a place can make, not how many times: a read
 *                made once per portal counts once. A new read fails here until
 *                its cap is raised, which needs the owner. The org read
 *                itself (`org.getPublicInfo` through `org-place`'s
 *                `readPlace`/`readPlaceOrg`) is not counted, as `parent()`'s
 *                (the org layout's) never was: swapping `parent()` for
 *                `readPlaceOrg` is the pattern part 10.8 asks for, and it
 *                charged the place one read for it (part 10.11). The same
 *                read made by the place itself still counts.
 *   listed       Every load has a cap, so a new one comes with its number. A
 *                place whose server load is gone asks nothing: its cap is
 *                lowered to 0 (removing it would need the owner).
 *   parse        A load file that does not parse fails. A page with only
 *                actions asks nothing on a page load: 0 reads.
 *
 * HELD ON PURPOSE. `HOLDS_FRAME` names the loads allowed to fail
 * frame-first, each with why. An entry that no longer fails it fails, so the
 * list only stays true.
 *
 * The fail-first proof reads the tree before part 10.10:
 *   git archive 1fbade9f9 apps/web/src | tar -x -C <dir>
 *   node scripts/check-loader-rule.mjs --src <dir>/apps/web/src
 * fails `/topics/[topicSlug]`, `/new`, `/you` and `/library` on frame-first.
 *
 * Usage: node scripts/check-loader-rule.mjs [--json] [--src <dir>]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { isEntrypoint } from '../../../scripts/checks/is-entrypoint.mjs';

const WEB_ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(WEB_ROOT, 'src');
export const ORG_ROUTES = join(SRC, 'routes', '_org', '[slug]');

/** The org read every place makes before anything else: never "a read it waits on". */
const ORG_READS = new Set(['readPlace', 'readPlaceOrg', 'parent']);
/**
 * That read's own worker call, as `org-place` makes it: never one of a
 * place's reads either, since `parent()` (the org layout's) is never counted.
 */
const ORG_READ = 'org.getPublicInfo';
/** Calls that start a read and hand back its promise: a part streamed when left unawaited. */
const STREAMERS = new Set(['settle', 'settled', 'start']);
const CHAINS = new Set(['then', 'catch', 'finally']);
/** The server api's groups (`$lib/server/api` createServerApi). */
const API_GROUPS = new Set([
  'access',
  'account',
  'admin',
  'agreements',
  'analytics',
  'auth',
  'categories',
  'checkout',
  'connect',
  'content',
  'courses',
  'fees',
  'films',
  'media',
  'org',
  'ownership',
  'subscription',
  'support',
  'tiers',
]);

/**
 * The loads allowed to wait on more than one read and stream none, each with
 * why: a chain, where each read needs the one before and the page draws
 * them all (there is no shell to send first), or a place known to be slow
 * that no part fixes yet. An entry that no longer holds fails, so the list
 * stays true; a new one is a reviewed change to this file.
 */
export const HOLDS_FRAME = new Map([
  [
    '/explore',
    'the search awaits its results and the creators, portals and topics it filters by, one after another; not in parts 10.10 or 10.11 (the 10.10 report names it)',
  ],
  [
    '/journeys/[journeySlug]/checkout',
    'a chain: the course, then its offer, and the page draws both',
  ],
  [
    '/journeys/[journeySlug]/checkout/success',
    'a chain: the course, then the payment it verifies before it draws anything',
  ],
]);

// ── Parsing ──────────────────────────────────────────────────────────────

function parseFile(file) {
  const text = readFileSync(file, 'utf8');
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  );
  return source;
}

const isFunctionLike = (node) =>
  ts.isFunctionDeclaration(node) ||
  ts.isFunctionExpression(node) ||
  ts.isArrowFunction(node) ||
  ts.isMethodDeclaration(node);

/** The name a call is made by: `f(…)` → f, `a.b.f(…)` → f. */
function calleeName(call) {
  const callee = call.expression;
  if (ts.isIdentifier(callee)) return callee.text;
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text;
  return null;
}

/** The `load` function of a route module, or null. */
export function findLoad(source) {
  let found = null;
  for (const statement of source.statements) {
    if (
      ts.isFunctionDeclaration(statement) &&
      statement.name?.text === 'load' &&
      statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      found = statement;
    }
    if (
      ts.isVariableStatement(statement) &&
      statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      for (const decl of statement.declarationList.declarations) {
        if (
          ts.isIdentifier(decl.name) &&
          decl.name.text === 'load' &&
          decl.initializer &&
          isFunctionLike(decl.initializer)
        ) {
          found = decl.initializer;
        }
      }
    }
  }
  return found;
}

/** A module's own functions by name (declarations and `const f = () => …`). */
function functionsOf(source) {
  const fns = new Map();
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      fns.set(statement.name.text, statement);
    }
    if (ts.isVariableStatement(statement)) {
      for (const decl of statement.declarationList.declarations) {
        if (
          ts.isIdentifier(decl.name) &&
          decl.initializer &&
          isFunctionLike(decl.initializer)
        ) {
          fns.set(decl.name.text, decl.initializer);
        }
      }
    }
  }
  return fns;
}

/** Imports from a module: local name → { from, imported }. */
function importsOf(source) {
  const imports = new Map();
  for (const statement of source.statements) {
    // `export { a } from 'x'` passes x's `a` on: read it as an import.
    if (
      ts.isExportDeclaration(statement) &&
      !statement.isTypeOnly &&
      statement.moduleSpecifier &&
      statement.exportClause &&
      ts.isNamedExports(statement.exportClause)
    ) {
      for (const el of statement.exportClause.elements) {
        if (el.isTypeOnly) continue;
        imports.set(el.name.text, {
          from: statement.moduleSpecifier.text,
          imported: (el.propertyName ?? el.name).text,
        });
      }
      continue;
    }
    if (!ts.isImportDeclaration(statement)) continue;
    if (statement.importClause?.isTypeOnly) continue;
    const from = statement.moduleSpecifier.text;
    const bindings = statement.importClause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) {
      for (const el of bindings.elements) {
        if (el.isTypeOnly) continue;
        imports.set(el.name.text, {
          from,
          imported: (el.propertyName ?? el.name).text,
        });
      }
    }
  }
  return imports;
}

/** Resolve an import to a file under src, for `$lib/…` and relative paths. */
function resolveImport(from, fromFile) {
  let base = null;
  // The tree the importing file is in (the checkout's, or an old one the
  // fail-first proof exported), so `$lib` resolves within it.
  const src = fromFile.slice(0, fromFile.lastIndexOf(`${sep}src${sep}`) + 4);
  if (from.startsWith('$lib/')) base = join(src, 'lib', from.slice(5));
  else if (from.startsWith('.')) base = resolve(dirname(fromFile), from);
  if (!base) return null;
  for (const candidate of [`${base}.ts`, join(base, 'index.ts'), base]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

// ── frame-first ──────────────────────────────────────────────────────────

/** Walk a function body without entering nested functions. */
function walkOwn(node, visit) {
  const go = (child) => {
    if (isFunctionLike(child)) return;
    visit(child);
    ts.forEachChild(child, go);
  };
  ts.forEachChild(node, go);
}

/** Whether an expression is a promise left unawaited (a streamed part). */
function isStreamed(expr, bound) {
  let e = expr;
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e)) {
    e = e.expression;
  }
  if (ts.isIdentifier(e)) return bound.has(e.text);
  if (!ts.isCallExpression(e)) return false;
  const name = calleeName(e);
  if (name && STREAMERS.has(name)) return true;
  if (
    ts.isPropertyAccessExpression(e.expression) &&
    CHAINS.has(e.expression.name.text)
  ) {
    return true;
  }
  if (
    ts.isPropertyAccessExpression(e.expression) &&
    ts.isIdentifier(e.expression.expression) &&
    e.expression.expression.text === 'Promise'
  ) {
    return true;
  }
  return false;
}

/** Count the streamed parts of a returned object literal, at any depth. */
function streamedIn(expr, bound) {
  if (!expr) return 0;
  let e = expr;
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e)) {
    e = e.expression;
  }
  if (!ts.isObjectLiteralExpression(e)) return 0;
  let n = 0;
  for (const prop of e.properties) {
    if (ts.isPropertyAssignment(prop)) {
      if (isStreamed(prop.initializer, bound)) n++;
      else n += streamedIn(prop.initializer, bound);
    } else if (ts.isShorthandPropertyAssignment(prop)) {
      if (bound.has(prop.name.text)) n++;
    }
  }
  return n;
}

/** How many reads an awaited expression stands for. */
function readsIn(expr) {
  let e = expr;
  while (ts.isParenthesizedExpression(e)) e = e.expression;
  if (ts.isCallExpression(e)) {
    const name = calleeName(e);
    if (name && ORG_READS.has(name)) return 0;
    if (
      name === 'all' &&
      ts.isPropertyAccessExpression(e.expression) &&
      ts.isIdentifier(e.expression.expression) &&
      e.expression.expression.text === 'Promise' &&
      e.arguments[0] &&
      ts.isArrayLiteralExpression(e.arguments[0])
    ) {
      return e.arguments[0].elements.length;
    }
  }
  return 1;
}

/**
 * What a function waits on before it answers, and what it streams. `helper`
 * resolves a call by name to a `$lib/server` helper's function (one level).
 */
export function frameOf(fn, helper = () => null, depth = 0) {
  let waits = 0;
  let streams = 0;
  // Names bound to an unawaited promise in this function (streamed parts).
  const bound = new Set();
  const body = fn.body;
  if (!body) return { waits, streams };
  walkOwn(body, (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      isStreamed(node.initializer, bound)
    ) {
      bound.add(node.name.text);
    }
  });
  const descend = (call) => {
    if (depth > 0 || !ts.isCallExpression(call)) return null;
    const name = calleeName(call);
    const target = name ? helper(name) : null;
    return target ? frameOf(target.fn, target.helper, depth + 1) : null;
  };
  walkOwn(body, (node) => {
    if (ts.isAwaitExpression(node)) {
      const inner = descend(node.expression);
      if (inner) {
        waits += inner.waits;
        streams += inner.streams;
      } else {
        waits += readsIn(node.expression);
      }
    }
    if (ts.isReturnStatement(node) && node.expression) {
      const ret = node.expression;
      if (ts.isCallExpression(ret) && !isStreamed(ret, bound)) {
        const inner = descend(ret);
        if (inner) {
          waits += inner.waits;
          streams += inner.streams;
        } else {
          waits += readsIn(ret);
        }
      } else {
        streams += streamedIn(ret, bound);
        // `{ ...(await x()) }` is counted by its await above.
      }
    }
  });
  // An arrow function with an expression body returns it.
  if (!ts.isBlock(body)) {
    streams += streamedIn(body, bound);
  }
  return { waits, streams };
}

// ── calls ────────────────────────────────────────────────────────────────

/** Parsed modules, by path: a census reads each once. */
const modules = new Map();
function moduleOf(file) {
  let m = modules.get(file);
  if (!m) {
    const source = parseFile(file);
    m = { file, source, fns: functionsOf(source), imports: importsOf(source) };
    modules.set(file, m);
  }
  return m;
}

/**
 * A module the reach follows: any of the app's own (a `lib` module or a
 * route's helper beside it), but never the per-request memo, which re-wraps
 * the api's own reads: each is counted where a place makes it, never once
 * for every place that takes the memoised api.
 */
function followed(file) {
  return file.endsWith('.ts') && !file.endsWith(`${sep}request-reads.ts`);
}

/** Whether an identifier is a reference, not a property's or a binding's name. */
function isReference(node) {
  const parent = node.parent;
  if (!parent) return false;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) {
    return false;
  }
  if (
    (ts.isPropertyAssignment(parent) ||
      ts.isMethodDeclaration(parent) ||
      ts.isPropertySignature(parent) ||
      ts.isPropertyDeclaration(parent) ||
      ts.isBindingElement(parent) ||
      ts.isVariableDeclaration(parent) ||
      ts.isFunctionDeclaration(parent) ||
      ts.isParameter(parent) ||
      ts.isImportSpecifier(parent)) &&
    parent.name === node
  ) {
    return false;
  }
  return true;
}

/**
 * What an imported name is: a remote function (one read, made in-process
 * when a load calls it), or a function of a module the reach follows, found
 * through any `export … from` that passes it on.
 */
function bindingOf(fromFile, imp, depth = 0) {
  if (!imp || depth > 4) return null;
  if (imp.from.startsWith('$lib/remote/')) {
    return { remote: `remote:${imp.imported}` };
  }
  const target = resolveImport(imp.from, fromFile);
  if (!target || !followed(target)) return null;
  const m = moduleOf(target);
  const fn = m.fns.get(imp.imported);
  if (fn) return { file: target, fn };
  return bindingOf(target, m.imports.get(imp.imported), depth + 1);
}

/**
 * Every distinct worker read a function can make: the reads it names itself
 * (callbacks included) and those of each function it calls or passes on, in
 * its own module or a `lib/server` module it imports.
 */
function readsReached(file, fn, seen = new Set()) {
  const reads = new Set();
  const key = `${file}#${fn.pos}`;
  if (seen.has(key)) return reads;
  seen.add(key);
  const { fns, imports } = moduleOf(file);
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      if (
        ts.isPropertyAccessExpression(callee) &&
        ts.isPropertyAccessExpression(callee.expression) &&
        API_GROUPS.has(callee.expression.name.text)
      ) {
        reads.add(`${callee.expression.name.text}.${callee.name.text}`);
      }
    }
    if (ts.isIdentifier(node) && isReference(node)) {
      const local = fns.get(node.text);
      const found = local
        ? { file, fn: local }
        : bindingOf(file, imports.get(node.text));
      if (found?.remote) reads.add(found.remote);
      else if (found && found.fn !== fn) {
        // The org read itself, made through `org-place` (`readPlace`,
        // `readPlaceOrg`), is not counted, as `parent()`'s is not: a place
        // that swaps one for the other is never charged for the same read.
        const orgPlace = found.file.endsWith(`${sep}org-place.ts`);
        for (const r of readsReached(found.file, found.fn, seen)) {
          if (!(orgPlace && r === ORG_READ)) reads.add(r);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  if (fn.body) visit(fn.body);
  return reads;
}

/** Every distinct worker read a load can make. */
export function readsOfLoad(file) {
  const load = findLoad(moduleOf(file).source);
  return load ? readsReached(file, load) : new Set();
}

// ── The census ───────────────────────────────────────────────────────────

/** Every server load under the org, the studio excluded. */
export function loaderFiles(root = ORG_ROUTES) {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (path === join(root, 'studio')) continue;
        walk(path);
      } else if (
        entry.name === '+page.server.ts' ||
        entry.name === '+layout.server.ts'
      ) {
        out.push(path);
      }
    }
  };
  walk(root);
  return out.sort();
}

/** A load's place, as the budgets file names it: its route below the org. */
export function placeOf(file) {
  const under = `${sep}_org${sep}[slug]${sep}`;
  const at = file.lastIndexOf(under);
  const rel = dirname(file.slice(at + under.length - 1))
    .split(sep)
    .join('/')
    .replace(/^\//, '');
  const bare = rel.replace(/\([^)]*\)\/?/g, '').replace(/\/$/, '');
  const route = `/${bare}`;
  return file.endsWith('+layout.server.ts') ? `${route} (frame)` : route;
}

/** One load's measurements. */
export function measure(file) {
  const { source, fns, imports } = moduleOf(file);
  if (source.parseDiagnostics?.length) {
    return { file, error: 'does not parse' };
  }
  const load = findLoad(source);
  // Only actions (a form's POST): a page load asks nothing of it.
  if (!load) return { file, waits: 0, streams: 0, reads: [] };
  // A helper the load awaits or returns: a function of its own module, or
  // one it imports (never a remote function, which is one read).
  const helper = (name) => {
    const local = fns.get(name);
    const found = local ? { fn: local } : bindingOf(file, imports.get(name));
    if (!found?.fn || found.fn === load) return null;
    return { fn: found.fn, helper: () => null };
  };
  const frame = frameOf(load, helper);
  return { file, ...frame, reads: [...readsOfLoad(file)].sort() };
}

/** Everything wrong with the loads, as lines to print. */
export function problemsOf(measured, budgets, holds_ = HOLDS_FRAME) {
  const problems = [];
  const budget = budgets?.budgets?.['workerCalls.perPlace'];
  const caps = budget?.places ?? {};
  for (const m of measured) {
    const place = placeOf(m.file);
    if (m.error) {
      problems.push(`parse: ${place} ${m.error}`);
      continue;
    }
    const holds = m.waits > 1 && m.streams === 0;
    if (holds && !holds_.has(place)) {
      problems.push(
        `frame-first: ${place} waits on ${m.waits} reads and streams none: await what its first paint draws, stream the rest (CLAUDE.md, Shell + Stream)`
      );
    }
    if (!holds && holds_.has(place)) {
      problems.push(
        `frame-first: ${place} no longer holds its frame: take it out of HOLDS_FRAME`
      );
    }
    if (!(place in caps)) {
      problems.push(
        `listed: ${place} has no cap in budgets.json workerCalls.perPlace.places (it names ${m.reads.length} reads)`
      );
      continue;
    }
    const cap = Math.min(caps[place], budget.limit);
    if (m.reads.length > cap) {
      problems.push(
        `calls: ${place} names ${m.reads.length} worker reads, over its cap of ${cap}: ${m.reads.join(', ')}`
      );
    }
  }
  for (const [place, cap] of Object.entries(caps)) {
    if (cap > 0 && !measured.some((m) => placeOf(m.file) === place)) {
      problems.push(
        `listed: ${place} has no server load now, so it asks nothing: lower its cap in budgets.json to 0 (lowering is free; removing a place needs the owner, src/lib/perf/budgets.ts)`
      );
    }
  }
  return problems;
}

/** The flags: `--json`, `--src <dir>`. Anything else is an error, never the real tree. */
export function argsOf(argv) {
  const args = { json: false, src: SRC };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') args.json = true;
    else if (arg === '--src' || arg.startsWith('--src=')) {
      const dir = arg === '--src' ? argv[++i] : arg.slice('--src='.length);
      if (!dir || dir.startsWith('--'))
        return { error: '--src needs a directory' };
      args.src = resolve(dir);
    } else return { error: `unknown flag ${arg}` };
  }
  if (!existsSync(join(args.src, 'routes', '_org', '[slug]'))) {
    return { error: `no org routes under ${args.src} (routes/_org/[slug])` };
  }
  return args;
}

function main() {
  const args = argsOf(process.argv.slice(2));
  if (args.error) {
    console.error(`check-loader-rule: ${args.error}`);
    process.exit(2);
  }
  const measured = loaderFiles(join(args.src, 'routes', '_org', '[slug]')).map(
    measure
  );
  if (measured.length === 0) {
    console.error('check-loader-rule: read 0 loads, so it checked nothing');
    process.exit(1);
  }
  const budgetsFile = join(args.src, 'lib', 'perf', 'budgets.json');
  const budgets = existsSync(budgetsFile)
    ? JSON.parse(readFileSync(budgetsFile, 'utf8'))
    : null;
  const problems = problemsOf(measured, budgets);
  // `--json`: each load's measurements, for setting a cap or a report.
  if (args.json) {
    const rows = measured.map(({ file, ...m }) => ({
      place: placeOf(file),
      ...m,
    }));
    console.log(JSON.stringify(rows, null, 1));
  } else {
    for (const m of measured) {
      if (m.error) continue;
      console.log(
        `${placeOf(m.file).padEnd(46)} waits ${String(m.waits).padStart(2)}  streams ${String(m.streams).padStart(2)}  reads ${String(m.reads.length).padStart(2)}`
      );
    }
  }
  if (problems.length > 0) {
    console.error(`\nThe loader rule failed (${problems.length}):`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  if (!args.json) {
    console.log(`\nThe loader rule holds for ${measured.length} loads.`);
  }
}

if (isEntrypoint(import.meta.url)) main();
