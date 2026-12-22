/**
 * `@codex/validation/pure` loads no zod (Codex-4mxee.10.17): walked from its
 * entry, every module it reaches at run time is one of the package's own
 * zod-free modules or `@codex/constants`, never `zod` and never a schema
 * module. A type-only import (`import type`, or every name `type`) is erased
 * at build time and is allowed: `pure/front.ts` takes `FrontSettings` that
 * way.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRY = resolve(SRC, 'pure/index.ts');
/** Packages the entry may load: they carry no schema. */
const ALLOWED_PACKAGES = new Set(['@codex/constants']);

/** Every run-time module path a file imports or re-exports. */
function runtimeImports(text: string): string[] {
  const code = text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const out: string[] = [];
  const re =
    /(?:^|[;\n])\s*(import|export)\s+(type\s+)?(?:([^'";]*?)\s+from\s+)?['"]([^'"]+)['"]/g;
  for (const [, kind, typeOnly, clause, path] of code.matchAll(re)) {
    if (typeOnly || !path) continue;
    if (kind === 'export' && clause === undefined) continue;
    const names = clause?.trim().match(/^\{([^}]*)\}$/)?.[1];
    if (names !== undefined) {
      const list = names
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (list.length > 0 && list.every((n) => n.startsWith('type '))) continue;
    }
    out.push(path);
  }
  return out;
}

function resolveModule(from: string, path: string): string {
  const base = resolve(dirname(from), path);
  for (const candidate of [`${base}.ts`, resolve(base, 'index.ts')]) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`${relative(SRC, from)}: cannot resolve ${path}`);
}

/** The entry's run-time closure: files reached, and packages named. */
function closure() {
  const files = new Set<string>();
  const packages = new Set<string>();
  const stack = [ENTRY];
  while (stack.length > 0) {
    const file = stack.pop() as string;
    if (files.has(file)) continue;
    files.add(file);
    for (const path of runtimeImports(readFileSync(file, 'utf8'))) {
      if (path.startsWith('.')) stack.push(resolveModule(file, path));
      else packages.add(path);
    }
  }
  return { files: [...files].map((f) => relative(SRC, f)).sort(), packages };
}

describe('@codex/validation/pure', () => {
  it('reaches no zod and no schema module at run time', () => {
    const { files, packages } = closure();
    expect([...packages].filter((p) => !ALLOWED_PACKAGES.has(p))).toEqual([]);
    expect(
      files.filter((f) => !f.startsWith('pure/') && f !== 'text.ts')
    ).toEqual([]);
    expect(files.length).toBeGreaterThan(5);
  });

  it('the walk sees a value import and skips a type-only one', () => {
    expect(runtimeImports("import { z } from 'zod';")).toEqual(['zod']);
    expect(runtimeImports("import './zod-config';")).toEqual(['./zod-config']);
    expect(runtimeImports("export * from './front';")).toEqual(['./front']);
    expect(
      runtimeImports("import type { A } from '../schemas/front';")
    ).toEqual([]);
    expect(
      runtimeImports("import { type A, type B } from '../schemas/front';")
    ).toEqual([]);
    expect(
      runtimeImports("import { type A, b } from '../schemas/front';")
    ).toEqual(['../schemas/front']);
    expect(runtimeImports("export type { A } from './x';")).toEqual([]);
  });
});
