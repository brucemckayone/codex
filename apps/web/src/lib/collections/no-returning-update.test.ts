/**
 * A census (Codex-vx6dk): no `.update(key, callback)` whose callback RETURNS
 * the new value instead of changing the draft.
 *
 * @tanstack/db 0.5.25 runs the callback on a change-tracking proxy and keeps
 * only what was assigned to it; the return value is thrown away
 * (dist/esm/proxy.js, `withChangeTracking`). So `update(key, () => item)`
 * changes nothing, with no error, and a test that mocks the collection passes
 * it. Four live sites did exactly that until this census; a write meant to
 * replace a row goes through `upsert` (./upsert.ts) instead.
 *
 * A callback is flagged when it cannot have changed the draft, or hands its
 * value back:
 * - it takes no parameter (there is no draft to change);
 * - its body is an expression (an arrow that returns that expression);
 * - its block returns a value.
 * The callback is the LAST argument, as in `update(key, config, callback)`.
 * A callback passed by name is not judged here. A one-argument `.update(fn)`
 * (a Svelte store) is not this API and is never flagged.
 *
 * Files are parsed, not searched: TypeScript's parser for `.ts`, Svelte's for
 * `.svelte` (scripts and markup alike), so a comment or a string that quotes
 * the form is not a finding.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse as parseSvelte } from 'svelte/compiler';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', '..');

/** Every `.ts` and `.svelte` file the app is built from: no tests, no generated messages. */
function codeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === '__tests__' || entry.name === 'paraglide'
        ? []
        : codeFiles(path);
    }
    const isCode = /\.(svelte|ts)$/.test(entry.name);
    return isCode && !/\.(test|spec)\.ts$/.test(entry.name) ? [path] : [];
  });
}

// ── TypeScript (.ts) ─────────────────────────────────────────────────────

/** A `return <value>` in this body, not counting nested functions' returns. */
function tsReturnsValue(node: ts.Node): boolean {
  if (ts.isReturnStatement(node)) return node.expression !== undefined;
  if (ts.isFunctionLike(node)) return false;
  return ts.forEachChild(node, tsReturnsValue) ?? false;
}

function tsHandsBack(fn: ts.ArrowFunction | ts.FunctionExpression): boolean {
  if (fn.parameters.length === 0) return true;
  if (!ts.isBlock(fn.body)) return true;
  return ts.forEachChild(fn.body, tsReturnsValue) ?? false;
}

/** The 1-based line of each returning `.update(key, …)` in TypeScript source. */
function returningUpdatesInTs(code: string, name = 'x.ts'): number[] {
  const source = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, true);
  const lines: number[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'update' &&
      node.arguments.length >= 2
    ) {
      const callback = node.arguments[node.arguments.length - 1];
      if (
        callback &&
        (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) &&
        tsHandsBack(callback)
      ) {
        lines.push(
          source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
        );
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return lines;
}

// ── Svelte (.svelte): ESTree from Svelte's own parser ────────────────────

interface EsNode {
  type: string;
  start: number;
  [key: string]: unknown;
}

const isEsNode = (value: unknown): value is EsNode =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { type?: unknown }).type === 'string';

const ES_FUNCTIONS = new Set([
  'ArrowFunctionExpression',
  'FunctionExpression',
  'FunctionDeclaration',
]);

/** Each child node of `node`, through arrays, skipping parser bookkeeping. */
function esChildren(node: object): EsNode[] {
  const children: EsNode[] = [];
  for (const [key, value] of Object.entries(node)) {
    if (key === 'metadata' || key === 'parent') continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      if (isEsNode(item)) children.push(item);
      else if (
        typeof item === 'object' &&
        item !== null &&
        !Array.isArray(item)
      )
        children.push(...esChildren(item));
    }
  }
  return children;
}

function esReturnsValue(node: EsNode): boolean {
  if (node.type === 'ReturnStatement') return node.argument != null;
  if (ES_FUNCTIONS.has(node.type)) return false;
  return esChildren(node).some(esReturnsValue);
}

function esHandsBack(fn: EsNode): boolean {
  const params = fn.params as unknown[];
  const body = fn.body as EsNode;
  if (params.length === 0) return true;
  if (body.type !== 'BlockStatement') return true;
  return esChildren(body).some(esReturnsValue);
}

function isReturningUpdate(node: EsNode): boolean {
  if (node.type !== 'CallExpression') return false;
  const callee = node.callee as EsNode;
  const args = node.arguments as EsNode[];
  if (callee.type !== 'MemberExpression' || callee.computed) return false;
  const property = callee.property as EsNode;
  if (property.type !== 'Identifier' || property.name !== 'update')
    return false;
  if (args.length < 2) return false;
  const callback = args[args.length - 1];
  return (
    callback !== undefined &&
    (callback.type === 'ArrowFunctionExpression' ||
      callback.type === 'FunctionExpression') &&
    esHandsBack(callback)
  );
}

/** The 1-based line of each returning `.update(key, …)` in a Svelte component. */
function returningUpdatesInSvelte(code: string): number[] {
  const root = parseSvelte(code, { modern: true });
  const lines: number[] = [];
  const seen = new WeakSet<object>();
  const visit = (node: EsNode) => {
    if (seen.has(node)) return;
    seen.add(node);
    if (isReturningUpdate(node)) {
      lines.push(code.slice(0, node.start).split('\n').length);
    }
    esChildren(node).forEach(visit);
  };
  esChildren(root).forEach(visit);
  return lines.sort((a, b) => a - b);
}

describe('the census finds the form, and only the form', () => {
  // The planted failures: each flagged line is one the library would ignore.
  const TS_FIXTURE = [
    'collection.update(key, () => item);',
    'collection.update(key, (draft) => item);',
    'collection.update(key, (draft) => ({ ...draft, name }));',
    'collection.update(key, { metadata }, () => item);',
    'collection.update(key, function (draft) { return item; });',
    'collection.update(key, (draft) => { draft.name = name; });',
    'collection.update([a, b], (drafts) => { for (const d of drafts) d.n = 1; });',
    'collection.update(key, (draft) => { draft.list = items.map((i) => { return i; }); });',
    'store.update((n) => n + 1);',
    'audioFade.update(audio, dt);',
    '// collection.update(key, () => item);',
    "const text = 'collection.update(key, () => item)';",
  ].join('\n');

  it('TypeScript: the five returning forms, none of the rest', () => {
    expect(returningUpdatesInTs(TS_FIXTURE)).toEqual([1, 2, 3, 4, 5]);
  });

  it('Svelte: in the script and in the markup, not in a comment', () => {
    const component = [
      '<script lang="ts">',
      '  collection.update(key, () => item);',
      '  collection.update(key, (draft: Item) => { draft.name = name; });',
      '  // collection.update(key, () => item);',
      '</script>',
      '<!-- collection.update(key, () => item) -->',
      '<button onclick={() => collection.update(key, () => item)}>Go</button>',
      '<button onclick={() => count.update((n) => n + 1)}>Add</button>',
    ].join('\n');

    expect(returningUpdatesInSvelte(component)).toEqual([2, 7]);
  });
});

describe('no collection update hands its value back instead of changing the draft', () => {
  it('every .ts and .svelte file under src/', () => {
    const found: string[] = [];
    for (const path of codeFiles(SRC)) {
      const code = readFileSync(path, 'utf8');
      if (!code.includes('.update(')) continue;
      const lines = path.endsWith('.svelte')
        ? returningUpdatesInSvelte(code)
        : returningUpdatesInTs(code, path);
      for (const line of lines) found.push(`${relative(SRC, path)}:${line}`);
    }

    // A row meant to be replaced goes through `upsert` (collections/upsert.ts).
    expect(found).toEqual([]);
  });
});
