#!/usr/bin/env node
/**
 * The :has() rule (Org Home part 10.18 step 9, Codex-4mxee.10.18): no rule
 * puts `:has()` before a subject the browser can't narrow. That is
 * `A:has(B) C` where C names no class, id, attribute or tag.
 *
 * WHY. Chromium keeps ONE descendant invalidation set for `:has()`, the union
 * of every rule's subject after a `:has()`, for the whole document. One
 * subject it can't narrow makes that set "the whole subtree". The shell
 * anchors `:has()` at the root: the toaster's `html:has([data-frame=inside])`
 * and the dock's `body:has([data-covers-page])`. So every node put into the
 * document marked the whole page for a restyle, paid at the next read:
 * - each `<link>` the background reads append;
 * - each part that streams in;
 * - each skeleton that arrives.
 * PERF-0 profiled the topic page, 2026-12-20. Style and layout by settled
 * doubled (156 → 315 ms), and `root-background.ts` went 1.8 → 12.4 ms,
 * though its own code was unchanged. The trace named it: "Invalidation set
 * invalidates subtree" on <html>, after "pseudo has". The one subject was a
 * dead utility's (`.content-grid--featured:has(> :nth-child(4)) >
 * :first-child`). With it narrowed, the topic page's style after usable went
 * 170 → 52 ms, and each style pass touched 9–75 elements, not 900.
 *
 * WHAT IT READS. Every `.css` file under `src/`, and every `.svelte` file's
 * `<style>`, each with svelte's own CSS parser. The set is per document, so
 * every page counts. In a `.svelte` file only a subject inside `:global()` is
 * read: svelte gives every other one the component's class.
 *
 * A subject is narrow if it has:
 * - a class, an id, an attribute or a tag (not `*`);
 * - or an `:is()`/`:where()`/`:global()` whose every argument's subject is
 *   narrow.
 * `:not()` alone, `*`, and a bare pseudo-class like `:first-child` are not.
 * A nested rule's `&` is its parent's selector.
 *
 * `KNOWN` names the rules still to narrow, each with why. They are only on
 * pages that draw page-builder blocks. An entry that no longer matches
 * anything fails, so the list only shrinks.
 *
 * The fail-first proof: the tree before step 9 fails on utilities.css.
 *
 * Usage: node scripts/check-has-rule.mjs [--src <dir>]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, parseCss } from 'svelte/compiler';
import { isEntrypoint } from '../../../scripts/checks/is-entrypoint.mjs';

const SRC = fileURLToPath(new URL('../src', import.meta.url));

/**
 * Rules still to narrow: `<file relative to src/> :: <its subject's parent>`,
 * with why. Each restyles the whole page at every insertion while its
 * stylesheet is in, so each is a bug to fix, not an exception.
 */
export const KNOWN = new Map([
  [
    'lib/page-builder/kit/styles/style-bold.css :: :has(> .lp-text) > *',
    "every child of a block head with a lead; its children are not one class (Eyebrow, Heading, Text, the editor's own), to narrow with the kit's owner",
  ],
  [
    'lib/page-builder/kit/styles/style-clean.css :: :has(> .lp-text) > :not(.lp-heading, .lp-text, .lp-facts)',
    "the same heads, less their words; to narrow with the kit's owner",
  ],
]);

/** The `.css` and `.svelte` files under `src`, relative to it, sorted. */
export function filesOf(src) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(css|svelte)$/.test(name))
        out.push(relative(src, path).split(sep).join('/'));
    }
  };
  walk(src);
  return out.sort();
}

const isPseudo = (s, ...names) =>
  s.type === 'PseudoClassSelector' && names.includes(s.name);
/** The complex selectors of a pseudo-class's arguments. */
const argsOf = (s) => s.args?.children ?? [];
const subjectOf = (complex) => complex.children[complex.children.length - 1];

/** Whether a selector part, or anything inside its arguments, is a `:has()`. */
function holdsHas(simple) {
  if (isPseudo(simple, 'has')) return true;
  return argsOf(simple).some((complex) =>
    complex.children.some((rel) => rel.selectors.some(holdsHas))
  );
}

/** Whether Chromium can narrow an invalidation on this compound. */
function narrow(rel, scoped, parent) {
  for (const s of rel.selectors) {
    if (
      s.type === 'ClassSelector' ||
      s.type === 'IdSelector' ||
      s.type === 'AttributeSelector'
    )
      return true;
    if (s.type === 'TypeSelector' && s.name !== '*') return true;
    if (s.type === 'NestingSelector' && parent?.narrow) return true;
    if (isPseudo(s, 'is', 'where') && argsOf(s).length > 0) {
      if (
        argsOf(s).every((complex) => narrow(subjectOf(complex), scoped, parent))
      )
        return true;
    }
    if (isPseudo(s, 'global') && argsOf(s).length > 0) {
      if (
        argsOf(s).every((complex) => narrow(subjectOf(complex), false, parent))
      )
        return true;
    }
  }
  // svelte gives a scoped compound the component's class
  return scoped && !rel.selectors.some((s) => isPseudo(s, 'global'));
}

/**
 * The compounds of a complex selector, with a lone `:global(<complex>)` taken
 * apart into its own, each with whether svelte scopes it.
 */
function compoundsOf(complex, scoped) {
  const out = [];
  for (const rel of complex.children) {
    const only = rel.selectors.length === 1 ? rel.selectors[0] : null;
    if (only && isPseudo(only, 'global') && argsOf(only).length === 1) {
      for (const inner of argsOf(only)[0].children)
        out.push({ rel: inner, scoped: false });
    } else out.push({ rel, scoped });
  }
  return out;
}

/** Every rule in `children` that puts :has() before a subject it can't narrow, as `{ line, selector }`. */
function wideIn(children, source, scoped, parent, out) {
  for (const node of children) {
    if (node.type === 'Atrule') {
      if (node.block) wideIn(node.block.children, source, scoped, parent, out);
      continue;
    }
    if (node.type !== 'Rule') continue;
    let hasAny = false;
    let allNarrow = true;
    for (const complex of node.prelude.children) {
      const parts = compoundsOf(complex, scoped);
      const subject = parts[parts.length - 1];
      const before = parts.slice(0, -1);
      const nestedHas = (rel) =>
        rel.selectors.some((s) => s.type === 'NestingSelector') &&
        parent?.hasHas;
      const hasBefore = before.some(
        ({ rel }) => rel.selectors.some(holdsHas) || nestedHas(rel)
      );
      const isNarrow = narrow(subject.rel, subject.scoped, parent);
      if (complex.children.some((rel) => rel.selectors.some(holdsHas)))
        hasAny = true;
      if (!isNarrow) allNarrow = false;
      if (hasBefore && !isNarrow) {
        const text = source
          .slice(complex.start, complex.end)
          .replace(/\s+/g, ' ');
        out.push({
          line: source.slice(0, complex.start).split('\n').length,
          selector: text,
        });
      }
    }
    wideIn(
      node.block.children,
      source,
      scoped,
      { hasHas: hasAny || Boolean(parent?.hasHas), narrow: allNarrow },
      out
    );
  }
  return out;
}

/** The wide rules in one file's source. */
export function wideRules(source, { svelte = false } = {}) {
  if (svelte) {
    const ast = parse(source, { modern: true });
    if (!ast.css) return [];
    return wideIn(ast.css.children, source, true, null, []);
  }
  return wideIn(parseCss(source).children, source, false, null, []);
}

/** What a KNOWN key names: the file and the selector from its last `:has(` on. */
const keyOf = (file, selector) =>
  `${file} :: ${selector.slice(selector.lastIndexOf(':has('))}`;

export function checkTree(src) {
  const files = filesOf(src);
  const seen = new Set();
  const problems = [];
  for (const file of files) {
    const source = readFileSync(join(src, file), 'utf8');
    let rules;
    try {
      rules = wideRules(source, { svelte: file.endsWith('.svelte') });
    } catch (error) {
      problems.push(
        `${file}: could not be parsed (${error instanceof Error ? error.message : String(error)})`
      );
      continue;
    }
    for (const { line, selector } of rules) {
      const key = keyOf(file, selector);
      if (KNOWN.has(key)) {
        seen.add(key);
        continue;
      }
      problems.push(
        `${file}:${line}: "${selector}" puts :has() before a subject the browser can't narrow, so every node put into the page restyles all of it. Give the subject a class, id, attribute or tag.`
      );
    }
  }
  for (const key of KNOWN.keys())
    if (!seen.has(key))
      problems.push(`KNOWN "${key}" matches nothing now: take it off the list`);
  return { files, problems };
}

export function argsOfCli(argv) {
  const args = { src: SRC };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--src') args.src = argv[++i];
    else throw new Error(`check-has-rule: unknown argument ${argv[i]}`);
  }
  return args;
}

function main() {
  let args;
  try {
    args = argsOfCli(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }
  const { files, problems } = checkTree(args.src);
  if (files.length === 0) {
    console.error('check-has-rule: read 0 files, so it checked nothing');
    process.exit(1);
  }
  if (problems.length > 0) {
    console.error(`The :has() rule failed (${problems.length}):`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log(`The :has() rule holds for ${files.length} files.`);
}

if (isEntrypoint(import.meta.url)) main();
