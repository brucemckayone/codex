#!/usr/bin/env node
/**
 * The skeleton rule (Org Home part 10.18 step 6, Codex-4mxee.10.18): an org
 * page draws a part it has not read yet one way only, with `Awaits`
 * (`src/lib/components/ui/Skeleton/Awaits.svelte`).
 *
 * WHY. The owner, 2026-12-19, on a piece page: "some of the content also for
 * the skeletons are loading in right away they are not fading in as we
 * expected ... its not smooth", and "its also not all skeletons ... feels
 * like ther should be a shared component that handles all of this no?".
 * They were right: the arrival (Condense, `arrive.ts`) was wired into two
 * files, while seventeen drew shapes of their own and thirteen had their own
 * shimmer or pulse. Each drew its wait differently, and most of what landed
 * just appeared. `Awaits` owns the wait's threshold, the Breath, the shapes'
 * boxes and the arrival; this keeps every org page on it.
 *
 * WHAT IT READS. Every `.svelte` and `.css` file an org page is drawn from:
 * `src/routes/_org/[slug]/` (the studio excluded), `src/routes/_creators/
 * [username]/`, `src/lib/components/` (the studio's, the brand studio's and
 * editor's, admin's and support's excluded: their skeletons wait for the
 * owner), `src/lib/page-builder/kit/` and `src/lib/styles/`. Each `.svelte`
 * file is parsed with svelte's own parser, so a comment or a string never
 * counts.
 *
 *   keyframes  No file defines a shimmer, pulse, skeleton, placeholder or
 *              loading keyframes of its own: the Breath is `Skeleton`'s.
 *              `NOT_A_WAIT` names the few that are not a part's wait (a
 *              loader, a decoration), each with why.
 *   await      No `{#await}`: a part that waits is an `Awaits`, so it stands
 *              as shapes and arrives, never just appears.
 *   shape      A `Skeleton` (or a shapes component, a `*Skeleton.svelte`) is
 *              drawn only inside an `Awaits`'s `waiting` snippet, or in a
 *              snippet drawn only there, or in a shapes component itself.
 *              `HELD` names the held pages: their shapes hand over to the
 *              page they hold (`PieceHeld`: `settle` → `arrive`).
 *   markup     No element outside a `waiting` snippet carries a skeleton's
 *              or shimmer's class: a wait drawn by hand.
 *
 * An entry in `NOT_A_WAIT` or `HELD` that no longer matches anything fails,
 * so the lists only stay true.
 *
 * The fail-first proof reads the tree before step 6:
 *   git archive ce38af8f0 apps/web/src | tar -x -C <dir>
 *   node scripts/check-skeleton-rule.mjs --src <dir>/apps/web/src
 * fails the piece page's shelf, For you's parts, the Front's, the inside's,
 * search's and the other shimmers.
 *
 * Usage: node scripts/check-skeleton-rule.mjs [--src <dir>]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'svelte/compiler';
import { isEntrypoint } from '../../../scripts/checks/is-entrypoint.mjs';

const SRC = fileURLToPath(new URL('../src', import.meta.url));

/** Where an org page is drawn from, relative to `src/`. */
const ROOTS = [
  'routes/_org/[slug]',
  'routes/_creators/[username]',
  'lib/components',
  'lib/page-builder/kit',
  'lib/styles',
];
/** Not an org page's, or waiting for the owner (studio and admin skeletons, 2026-12-19). */
const OUTSIDE = [
  'routes/_org/[slug]/studio',
  'lib/components/studio',
  'lib/components/brand-studio',
  'lib/components/brand-editor',
  'lib/components/admin',
  'lib/components/support',
  'lib/components/page-builder/editor',
  // The platform's own library (/library), not an org page.
  'lib/components/library/LibraryPageView.svelte',
  // The rule's own component: the one place a wait is drawn.
  'lib/components/ui/Skeleton',
];

const WAIT_NAME = /shimmer|pulse|skeleton|skel\b|placeholder|loading/i;
const WAIT_CLASS = /(^|[\s_-])(skeleton|skel|shimmer)([\s_-]|$)/i;

/**
 * Keyframes that are not a part's wait, `file :: name`, each with why. The
 * rule is about a part standing in for what it has not read; a loader on a
 * control or the page, or a decoration, is not one.
 */
export const NOT_A_WAIT = new Map([
  [
    'lib/components/ui/Feedback/Spinner/Spinner.svelte :: pulse',
    'a loader: a control or a dialog busy with what it was asked to do, not a part waiting on a read',
  ],
  [
    'lib/components/ui/Feedback/NavigationProgress/NavigationProgress.svelte :: pulse',
    "the page's own progress bar while the router reads the next page, not a part of one",
  ],
  [
    'lib/components/VideoPlayer/styles.css :: vp-loading-drift',
    "the player's veil over its own drawn box while the film buffers (also mid-play): a loader; it fades as the picture comes",
  ],
  [
    'lib/components/VideoPlayer/styles.css :: vp-loading-shimmer',
    "the same veil's light: a loader over the player's drawn box",
  ],
  [
    'lib/components/content/ContentDetailView.svelte :: lock-pulse',
    "a locked piece's lock, breathing over its picture: a decoration, nothing is read",
  ],
  [
    'routes/_org/[slug]/(space)/pricing/+page.svelte :: glowPulse',
    "the featured plan's glow: a decoration, nothing is read",
  ],
  [
    'routes/_org/[slug]/(space)/journeys/[journeySlug]/checkout/success/JourneyCheckoutSuccess.svelte :: ret-pulse',
    'a loader: the payment being confirmed (CappedChecks), not a part of the page',
  ],
]);

/** Held pages: the first frame of a page a press opens, whose shapes hand over to that page itself. */
export const HELD = new Map([
  [
    'lib/components/piece/PieceHeld.svelte',
    "a piece's held page: its shapes stand where the page's blocks will, and the page becomes itself from them (settle → arrive, in its own effect)",
  ],
]);

// ── Files ────────────────────────────────────────────────────────────────

const rel = (src, file) => relative(src, file).split(sep).join('/');

export function filesOf(src) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      const at = rel(src, path);
      if (OUTSIDE.some((o) => at === o || at.startsWith(`${o}/`))) continue;
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(svelte|css)$/.test(name) && !/\.(stories|test)\./.test(name))
        out.push(path);
    }
  };
  for (const root of ROOTS)
    if (existsSync(join(src, root))) walk(join(src, root));
  return out;
}

// ── One file ─────────────────────────────────────────────────────────────

const lineOf = (text, at) => text.slice(0, at).split('\n').length;

/** What a file breaks, as `file:line rule: what`. `seen` collects the allow-list entries it used. */
export function checkFile(src, file, seen = new Set()) {
  const at = rel(src, file);
  const text = readFileSync(file, 'utf8');
  const problems = [];
  const keyframes = (css, offset = 0) => {
    for (const m of css.matchAll(/@keyframes\s+(?:-global-)?([\w-]+)/g)) {
      const name = m[1];
      if (!WAIT_NAME.test(name)) continue;
      const key = `${at} :: ${name}`;
      if (NOT_A_WAIT.has(key)) {
        seen.add(key);
        continue;
      }
      problems.push(
        `${at}:${lineOf(text, offset + m.index)} keyframes: "${name}" is a wait's motion of its own; a part waits in Awaits, as Skeleton's Breath`
      );
    }
  };
  if (file.endsWith('.css')) {
    keyframes(text);
    return problems;
  }

  let ast;
  try {
    ast = parse(text, { modern: true });
  } catch (error) {
    return [
      `${at} parse: ${error instanceof Error ? error.message : String(error)}`,
    ];
  }
  if (ast.css) keyframes(text.slice(ast.css.start, ast.css.end), ast.css.start);

  const shapesFile = /Skeleton\.svelte$/.test(basename(file));
  const held = HELD.has(at);
  if (held) seen.add(at);

  // Snippets drawn only inside a waiting snippet may draw shapes too.
  const snippets = new Map();
  /** For each snippet name, whether every `{@render name()}` is inside a waiting snippet. */
  const renders = new Map();

  const isWaiting = (node, parent) =>
    node.type === 'SnippetBlock' &&
    node.expression?.name === 'waiting' &&
    parent?.type === 'Component' &&
    parent.name === 'Awaits';

  const visit = (node, parent, ctx) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) visit(child, parent, ctx);
      return;
    }
    let inner = ctx;
    if (isWaiting(node, ctx.component)) inner = { ...ctx, waiting: true };
    else if (node.type === 'SnippetBlock') {
      snippets.set(node.expression?.name, node);
      inner = { ...ctx, snippet: node.expression?.name };
    }
    if (node.type === 'Component') inner = { ...inner, component: node };
    else if (node.type === 'RegularElement' || node.type === 'SvelteElement')
      inner = { ...inner, component: null };

    const allowed = inner.waiting || shapesFile || held;
    const line = node.start != null ? lineOf(text, node.start) : 0;

    if (node.type === 'AwaitBlock') {
      problems.push(
        `${at}:${line} await: {#await} draws a part that waits; draw it with Awaits`
      );
    }
    if (node.type === 'RenderTag') {
      const name =
        node.expression?.callee?.name ??
        node.expression?.expression?.callee?.name;
      if (name) {
        const was = renders.get(name) ?? true;
        renders.set(name, was && Boolean(inner.waiting));
      }
    }
    if (
      node.type === 'Component' &&
      (node.name === 'Skeleton' || /Skeleton$/.test(node.name))
    ) {
      if (!allowed) {
        if (inner.snippet)
          ctx.shapesIn.push({ snippet: inner.snippet, line, name: node.name });
        else
          problems.push(
            `${at}:${line} shape: <${node.name}> outside an Awaits's waiting snippet; a shape only stands while its part is read`
          );
      }
    }
    if (node.type === 'RegularElement' && !allowed) {
      const cls = node.attributes?.find(
        (a) => a.type === 'Attribute' && a.name === 'class'
      );
      const words = Array.isArray(cls?.value)
        ? cls.value
            .filter((v) => v.type === 'Text')
            .map((v) => v.data)
            .join(' ')
        : '';
      if (words.split(/\s+/).some((w) => WAIT_CLASS.test(w))) {
        if (inner.snippet)
          ctx.shapesIn.push({
            snippet: inner.snippet,
            line,
            name: `.${words.trim()}`,
          });
        else
          problems.push(
            `${at}:${line} markup: class "${words.trim()}" draws a wait by hand; draw its shapes with Skeleton inside Awaits`
          );
      }
    }
    for (const key of Object.keys(node)) {
      if (
        key === 'start' ||
        key === 'end' ||
        key === 'metadata' ||
        key === 'expression'
      )
        continue;
      const value = node[key];
      if (value && typeof value === 'object') visit(value, node, inner);
    }
  };
  const ctx = { waiting: false, component: null, snippet: null, shapesIn: [] };
  visit(ast.fragment, null, ctx);
  for (const { snippet, line, name } of ctx.shapesIn) {
    if (renders.get(snippet) === true) continue;
    problems.push(
      `${at}:${line} shape: ${name} in {#snippet ${snippet}()}, which is drawn outside an Awaits's waiting snippet`
    );
  }
  return problems;
}

// ── All of it ────────────────────────────────────────────────────────────

export function checkTree(src) {
  const files = filesOf(src);
  const seen = new Set();
  const problems = files.flatMap((file) => checkFile(src, file, seen));
  for (const key of NOT_A_WAIT.keys())
    if (!seen.has(key))
      problems.push(
        `NOT_A_WAIT "${key}" matches nothing now: take it off the list`
      );
  for (const key of HELD.keys())
    if (!seen.has(key))
      problems.push(
        `HELD "${key}" is not a file the rule reads now: take it off the list`
      );
  return { files, problems };
}

export function argsOf(argv) {
  const args = { src: SRC };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--src') args.src = argv[++i];
    else throw new Error(`check-skeleton-rule: unknown argument ${argv[i]}`);
  }
  return args;
}

function main() {
  let args;
  try {
    args = argsOf(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }
  const { files, problems } = checkTree(args.src);
  if (files.length === 0) {
    console.error('check-skeleton-rule: read 0 files, so it checked nothing');
    process.exit(1);
  }
  if (problems.length > 0) {
    console.error(`The skeleton rule failed (${problems.length}):`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log(`The skeleton rule holds for ${files.length} files.`);
}

if (isEntrypoint(import.meta.url)) main();
