/**
 * Tests for the skeleton rule (Org Home part 10.18 step 6, Codex-4mxee.10.18).
 *
 * node:test, as for the other web gates. Each case writes a throwaway `src/`
 * tree; the real one is never touched. Every rule is shown to fire on a
 * planted wait drawn by hand and to stay quiet on the same part drawn with
 * Awaits, and the gate is run once through a symlink as CI runs it.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkTree, HELD, NOT_A_WAIT } from './check-skeleton-rule.mjs';

const GATE = fileURLToPath(
  new URL('./check-skeleton-rule.mjs', import.meta.url)
);
const PAGE = 'routes/_org/[slug]/(space)/x/+page.svelte';

let root;
const write = (path, text) => {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};
/** Every allow-listed file, as it is today, so a case sees only its own problems. */
const allowListed = () => {
  const sheets = new Map();
  for (const key of NOT_A_WAIT.keys()) {
    const [file, name] = key.split(' :: ');
    sheets.set(
      file,
      `${sheets.get(file) ?? ''}@keyframes ${name} { to { opacity: 1; } }\n`
    );
  }
  for (const [file, css] of sheets)
    write(file, file.endsWith('.css') ? css : `<style>${css}</style>\n`);
  for (const file of HELD.keys()) write(file, '<Skeleton />\n');
};
const problems = () => checkTree(root).problems;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'skeleton-rule-'));
  allowListed();
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('quiet on a part drawn with Awaits: its shapes in the waiting snippet, or in a snippet drawn only there', () => {
  write(
    PAGE,
    `{#snippet rows()}<Skeleton height="1rem" /><div class="x-skel"></div>{/snippet}
<Awaits value={read}>
  {#snippet waiting()}<Skeleton words={12} />{@render rows()}<ForYouPartSkeleton />{/snippet}
  {#snippet children(v)}<p>{v}</p>{/snippet}
</Awaits>
`
  );
  write(
    'lib/components/for-you/ForYouPartSkeleton.svelte',
    '<div class="fy-skel"><Skeleton /></div>\n'
  );
  assert.deepEqual(problems(), []);
});

test('fails an {#await}, with or without its pending branch', () => {
  write(
    PAGE,
    '{#await a}<p>…</p>{:then v}<p>{v}</p>{/await}\n{#await b then v}<p>{v}</p>{/await}\n'
  );
  const found = problems();
  assert.equal(
    found.filter((p) => p.includes(' await: ')).length,
    2,
    found.join('\n')
  );
});

test('fails a shape drawn outside a waiting snippet, and one in a snippet drawn outside it', () => {
  write(
    PAGE,
    `{#snippet rows()}<Skeleton />{/snippet}
{#if loading}<Skeleton height="1rem" />{@render rows()}{:else}<p>in</p>{/if}
<Awaits value={read}>{#snippet children(v)}<ForYouPartSkeleton />{/snippet}</Awaits>
`
  );
  const found = problems();
  assert.equal(
    found.filter((p) => p.includes(' shape: ')).length,
    3,
    found.join('\n')
  );
});

test('fails a wait drawn by hand: a skeleton or shimmer class outside a waiting snippet', () => {
  write(
    PAGE,
    '<div class="card skeleton--thumb"></div><span class="sr-shimmer"></span><p class="skeletal">ok</p>\n'
  );
  const found = problems();
  assert.equal(
    found.filter((p) => p.includes(' markup: ')).length,
    2,
    found.join('\n')
  );
});

test('fails a shimmer or pulse of its own, in a component or a stylesheet', () => {
  write(
    PAGE,
    '<p>x</p>\n<style>@keyframes x-shimmer { to { opacity: 0.5; } } @keyframes slide { to { opacity: 1; } }</style>\n'
  );
  write(
    'lib/components/front/front.css',
    '@keyframes fr-pulse { to { opacity: 1; } }\n'
  );
  const found = problems();
  assert.equal(
    found.filter((p) => p.includes(' keyframes: ')).length,
    2,
    found.join('\n')
  );
});

test('reads no file outside an org page: the studio, admin and the rule’s own component', () => {
  write(
    'routes/_org/[slug]/studio/x/+page.svelte',
    '{#await a then v}{v}{/await}\n'
  );
  write(
    'lib/components/studio/X.svelte',
    '<style>@keyframes shimmer { to { opacity: 1; } }</style>\n'
  );
  write(
    'lib/components/ui/Skeleton/Skeleton.svelte',
    '<style>@keyframes skeleton-breath { to { opacity: 1; } }</style>\n'
  );
  assert.deepEqual(problems(), []);
});

test('an allow-list entry that matches nothing fails, so the lists stay true', () => {
  rmSync(join(root, 'lib/components/ui/Feedback/Spinner/Spinner.svelte'));
  const found = problems();
  assert.ok(
    found.some((p) => p.startsWith('NOT_A_WAIT') && p.includes('Spinner')),
    found.join('\n')
  );
});

test('the gate exits 1 on a planted wait and 0 on the tree without it, run through a symlink', () => {
  const link = join(mkdtempSync(join(tmpdir(), 'skeleton-gate-')), 'gate.mjs');
  symlinkSync(GATE, link);
  write(PAGE, '{#await a then v}{v}{/await}\n');
  const failed = spawnSync(process.execPath, [link, '--src', root], {
    encoding: 'utf8',
  });
  assert.equal(failed.status, 1, failed.stderr);
  assert.match(failed.stderr, /await: \{#await\}/);
  write(
    PAGE,
    '<Awaits value={a}>{#snippet children(v)}{v}{/snippet}</Awaits>\n'
  );
  const held = spawnSync(process.execPath, [link, '--src', root], {
    encoding: 'utf8',
  });
  assert.equal(held.status, 0, held.stderr);
});
