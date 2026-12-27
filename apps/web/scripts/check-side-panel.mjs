#!/usr/bin/env node
/**
 * The side-panel rule (Org Home part 10.18, Codex-4mxee.10.18): a page with
 * a panel down its right-hand side draws it with SidePanelPage
 * (lib/components/layout/SidePanelPage), never by hand.
 *
 * WHY. The owner, 2026-12-21: "the library side bar is not on the far
 * right". The kind views and Your library each built their own column and
 * panel. The library's copy kept the page's cap, so from 1440 its grid sat
 * centred and the panel stopped short of the window's edge. The action bar
 * was told "a panel is drawn" by a separate flag, so it placed itself as if
 * the panel were flush right, and the two disagreed. SidePanelPage now owns
 * the column, the panel and the flag the bar reads. This gate keeps a third
 * copy from being built.
 *
 * WHAT IT FAILS. In a `.css` file, or a `.svelte` file's `<style>`, under
 * `routes/_org/` or `lib/components/`:
 * - a grid column of `var(--container-drawer)`: the panel's column laid out
 *   by hand;
 * - a sticky panel the window's full height: a selector whose rules declare
 *   `position: sticky` and a height of `100dvh` (or `vh`, `svh`, `lvh`).
 *   The rules are merged by selector text across the file, so a panel split
 *   between a base rule and an `@media` rule is read as one.
 * And in any `.svelte`, `.ts` or `.js` file under `src/`, outside tests: a
 * call of `claimSidePanel`. The bar reads that claim as "a panel is drawn",
 * so a page that claims it without the layout puts the two out of step.
 *
 * WHAT IT SKIPS. SidePanelPage itself, and the studio and the page builder,
 * whose editors draw their own full-height chrome. And a portal's drawn sales
 * pages: each is a scene as wide as the window that stands still while the
 * page is scrolled, with nothing beside it, so it is no side panel.
 *
 * The fail-first proof: 807a97b46's library page and KindView each fail it
 * twice, once for the column and once for the panel.
 *
 * Usage: node scripts/check-side-panel.mjs [--src <dir>]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, parseCss } from 'svelte/compiler';
import { isEntrypoint } from '../../../scripts/checks/is-entrypoint.mjs';

const SRC = fileURLToPath(new URL('../src', import.meta.url));

/** The shared layout: the one place a side panel is drawn. */
export const LAYOUT = 'lib/components/layout/SidePanelPage/';
/** Where pages lay themselves out, relative to `src/`. */
export const SCOPES = ['routes/_org/', 'lib/components/'];
/** Inside a scope, and no side panel: the layout, the editors, the drawn scenes. */
export const SKIPPED = [
  LAYOUT,
  'lib/components/studio/',
  'lib/components/page-builder/',
  'lib/components/portal-page/drawn/',
  'routes/_org/[slug]/studio/',
];

const COLUMNS = new Set([
  'grid-template-columns',
  'grid-template',
  'grid',
  'grid-auto-columns',
]);
const HEIGHTS = new Set([
  'block-size',
  'height',
  'min-block-size',
  'min-height',
  'max-block-size',
  'max-height',
]);
const FULL_HEIGHT = /\b100[dsl]?vh\b/;
const DRAWER = /var\(\s*--container-drawer\b/;

/** Every file under `src` with one of `extensions`, relative to it, sorted. */
export function filesOf(src, extensions) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (extensions.some((ext) => name.endsWith(ext)))
        out.push(relative(src, path).split(sep).join('/'));
    }
  };
  walk(src);
  return out.sort();
}

/** Whether a file, relative to `src/`, is a page's own layout to read. */
export const inScope = (file) =>
  SCOPES.some((s) => file.startsWith(s)) &&
  !SKIPPED.some((s) => file.startsWith(s));

const isTest = (file) =>
  /\.(test|spec)\.[cm]?[jt]s$/.test(file) || file.includes('/__tests__/');

const lineAt = (source, offset) => source.slice(0, offset).split('\n').length;
const textOf = (source, node) =>
  source.slice(node.start, node.end).replace(/\s+/g, ' ').trim();

/** A rule's own declarations, and those in the at-rules nested in it: they style the same element. */
function declarationsOf(block) {
  const out = [];
  for (const node of block.children) {
    if (node.type === 'Declaration') out.push(node);
    else if (node.type === 'Atrule' && node.block)
      out.push(...declarationsOf(node.block));
  }
  return out;
}

/** Every rule in `children`, nested ones included, as `{ selector, declarations }`. */
function rulesIn(children, source, out) {
  for (const node of children) {
    if (node.type === 'Atrule') {
      if (node.block) rulesIn(node.block.children, source, out);
      continue;
    }
    if (node.type !== 'Rule') continue;
    out.push({
      selector: textOf(source, node.prelude),
      declarations: declarationsOf(node.block),
    });
    rulesIn(node.block.children, source, out);
  }
  return out;
}

/** The hand-built side panels in one file's CSS, as `{ line, selector, why }`. */
export function panelRules(source, { svelte = false } = {}) {
  let children;
  if (svelte) {
    const ast = parse(source, { modern: true });
    if (!ast.css) return [];
    children = ast.css.children;
  } else children = parseCss(source).children;

  const out = [];
  /** selector → where it is sticky, and where it is the window's height */
  const panels = new Map();
  for (const { selector, declarations } of rulesIn(children, source, [])) {
    const seen = panels.get(selector) ?? { sticky: null, tall: null };
    for (const d of declarations) {
      const property = d.property.toLowerCase();
      const value = String(d.value);
      if (COLUMNS.has(property) && DRAWER.test(value))
        out.push({ line: lineAt(source, d.start), selector, why: 'column' });
      if (property === 'position' && /^sticky\b/i.test(value.trim()))
        seen.sticky ??= d;
      if (HEIGHTS.has(property) && FULL_HEIGHT.test(value)) seen.tall ??= d;
    }
    panels.set(selector, seen);
  }
  for (const [selector, { sticky, tall }] of panels)
    if (sticky && tall)
      out.push({ line: lineAt(source, tall.start), selector, why: 'panel' });
  return out.sort((a, b) => a.line - b.line);
}

/** The lines of `source` that call `claimSidePanel`, comments left out. */
export function claimsIn(source) {
  const blank = (m) => m.replace(/[^\n]/g, ' ');
  const code = source
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(
      /(^|[^:])\/\/[^\n]*/g,
      (m, before) => before + blank(m.slice(before.length))
    );
  const lines = [];
  for (const m of code.matchAll(/\bclaimSidePanel\b/g))
    lines.push(lineAt(code, m.index));
  return lines;
}

const WHY = {
  column:
    'lays out a column of var(--container-drawer) by hand. Pass the panel to SidePanelPage (lib/components/layout/SidePanelPage): it sets the column flush right and tells the action bar.',
  panel:
    'is a sticky panel the full height of the window, drawn by hand. Pass its content to SidePanelPage (lib/components/layout/SidePanelPage) as `panel`.',
};

export function checkTree(src) {
  const styled = filesOf(src, ['.css', '.svelte']).filter(inScope);
  const problems = [];
  for (const file of styled) {
    const source = readFileSync(join(src, file), 'utf8');
    let found;
    try {
      found = panelRules(source, { svelte: file.endsWith('.svelte') });
    } catch (error) {
      problems.push(
        `${file}: could not be parsed (${error instanceof Error ? error.message : String(error)})`
      );
      continue;
    }
    for (const { line, selector, why } of found)
      problems.push(`${file}:${line}: "${selector}" ${WHY[why]}`);
  }
  for (const file of filesOf(src, ['.svelte', '.ts', '.js'])) {
    if (file.startsWith(LAYOUT) || isTest(file)) continue;
    for (const line of claimsIn(readFileSync(join(src, file), 'utf8')))
      problems.push(
        `${file}:${line}: uses claimSidePanel. Only SidePanelPage may: the action bar reads the claim as "a panel is drawn", so it must come from the layout that draws one.`
      );
  }
  return { files: styled, problems };
}

export function argsOfCli(argv) {
  const args = { src: SRC };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--src') args.src = argv[++i];
    else throw new Error(`check-side-panel: unknown argument ${argv[i]}`);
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
    console.error('check-side-panel: read 0 files, so it checked nothing');
    process.exit(1);
  }
  if (problems.length > 0) {
    console.error(`The side-panel rule failed (${problems.length}):`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log(`The side-panel rule holds for ${files.length} files.`);
}

if (isEntrypoint(import.meta.url)) main();
