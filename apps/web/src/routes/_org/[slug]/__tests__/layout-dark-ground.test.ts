// @vitest-environment node
/**
 * The dark ground on the server (round B3, decision 2, Codex-4mxee.2.3).
 *
 * The org layout injects the brand inputs as `style:` directives, so the
 * server's HTML carries them before any script runs (multi-tenancy reference
 * 12, the Codex-wcwpw SSR rule). With no dark ground saved, `--brand-bg-dark`
 * must already be the one made from the light ground there: a value only the
 * browser wrote would paint the light ground in dark mode until hydration,
 * which is the bug. The auth pages paint the org's brand the same way.
 *
 * A SOURCE test, the weaker instrument: neither layout has a render harness
 * (see `layout-brand-inputs-write-back.test.ts`); what `darkGround` returns
 * is held by brand-editor/ground.test.ts and the editor's injection by
 * css-injection.test.ts. Each layout is read with svelte's own parser, so a
 * comment is not code. Only a top-level `$derived` counts, the form the
 * server evaluates while it renders; an effect, onMount or a branch fails it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'svelte/compiler';
import { describe, expect, it } from 'vitest';

const routes = join(import.meta.dirname, '..', '..', '..');
const LAYOUTS = {
  org: join(routes, '_org', '[slug]', '+layout.svelte'),
  auth: join(routes, '(auth)', '+layout.svelte'),
} as const;

/** A layout read with svelte's parser: its script's derivations, imports and directives. */
function read(path: string) {
  const source = readFileSync(path, 'utf8');
  const ast = parse(source, { modern: true });
  const body = ast.instance?.content.body ?? [];

  /** A node exactly as written. */
  function at(node: object | null | undefined): string | undefined {
    if (!node || !('start' in node) || !('end' in node)) return undefined;
    const { start, end } = node;
    return typeof start === 'number' && typeof end === 'number'
      ? source.slice(start, end)
      : undefined;
  }

  /** Every `style:` directive in the markup, as `style:<name>=<value>`. */
  function styleDirectives(node: unknown, out: string[] = []): string[] {
    if (Array.isArray(node)) {
      for (const child of node) styleDirectives(child, out);
      return out;
    }
    if (typeof node !== 'object' || node === null) return out;
    if (
      'type' in node &&
      node.type === 'StyleDirective' &&
      'name' in node &&
      'value' in node &&
      typeof node.value === 'object'
    ) {
      out.push(`style:${String(node.name)}=${at(node.value)}`);
    }
    for (const [key, child] of Object.entries(node)) {
      if (key !== 'metadata') styleDirectives(child, out);
    }
    return out;
  }

  /** The argument of a top-level `const <name> = $derived(…)`, as written. */
  function derived(name: string): string | undefined {
    for (const statement of body) {
      if (statement.type !== 'VariableDeclaration') continue;
      for (const { id, init } of statement.declarations) {
        if (id.type !== 'Identifier' || id.name !== name) continue;
        if (
          init?.type !== 'CallExpression' ||
          init.callee.type !== 'Identifier' ||
          init.callee.name !== '$derived'
        )
          return undefined;
        return at(init.arguments[0])?.replace(/\s+/g, ' ');
      }
    }
    return undefined;
  }

  /** Where a named import comes from. */
  function importedFrom(name: string): string | undefined {
    for (const statement of body) {
      if (statement.type !== 'ImportDeclaration') continue;
      const found = statement.specifiers.some(
        (spec) =>
          spec.type === 'ImportSpecifier' &&
          spec.local.name === name &&
          spec.imported.type === 'Identifier' &&
          spec.imported.name === name
      );
      if (found) return String(statement.source.value);
    }
    return undefined;
  }

  return {
    derived,
    importedFrom,
    styleDirectives: () => styleDirectives(ast.fragment),
  };
}

describe.each(
  Object.entries(LAYOUTS)
)('the %s layout writes the dark ground on the server', (_name, path) => {
  const layout = read(path);

  it('paints the dark ground from the saved one, else the one made from the light ground', () => {
    expect(layout.importedFrom('darkGround')).toBe('$lib/brand-editor/ground');
    expect(layout.derived('brandBackgroundDark')).toBe(
      'darkGround({ background: brandBackground, backgroundDark: darkColorOverrides?.backgroundColor })'
    );
    // The light ground is the painted one `data-org-bg` reads.
    expect(layout.derived('brandBackground')).toMatch(
      /^paintableColour\([\w?.]+\.brandColors\?\.background\)$/
    );
  });

  it('measures the dark links’ ground from the one it paints', () => {
    expect(layout.derived('groundVars')).toBe(
      'groundLuminanceVars({ background: brandBackground, backgroundDark: brandBackgroundDark })'
    );
  });
});

describe('the dark ground reaches the element the server renders', () => {
  it('org: the bound inputs carry it', () => {
    expect(read(LAYOUTS.org).derived('brandInputVars')).toContain(
      "'--brand-bg-dark': brandBackgroundDark,"
    );
  });

  it('auth: its style directive carries it', () => {
    expect(read(LAYOUTS.auth).styleDirectives()).toContain(
      'style:--brand-bg-dark={brandBackgroundDark}'
    );
  });
});
