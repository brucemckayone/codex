/**
 * Tests for the :has() rule (Org Home part 10.18 step 9, Codex-4mxee.10.18).
 *
 * node:test, as for the other web gates. Each subject the browser can't
 * narrow is shown to fire, and the same rule with a narrow subject to stay
 * quiet. The tree cases write a throwaway `src/`; the real one is never
 * touched. The gate runs once through a symlink, as CI runs it.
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

import { checkTree, KNOWN, wideRules } from './check-has-rule.mjs';

const GATE = fileURLToPath(new URL('./check-has-rule.mjs', import.meta.url));
const wide = (css, svelte = false) =>
  wideRules(svelte ? `<div></div><style>${css}</style>` : css, { svelte }).map(
    (r) => r.selector
  );

test('a :has() before a bare pseudo-class subject fires (the dead featured grid)', () => {
  assert.deepEqual(
    wide(
      '@media (--sm) { .grid:has(> :nth-child(4)) > :first-child { grid-column: span 2; } }'
    ),
    ['.grid:has(> :nth-child(4)) > :first-child']
  );
});

test('a :has() before *, :not() or a :where() of them fires', () => {
  assert.equal(wide('.a:has(.b) > * { x: 1 }').length, 1);
  assert.equal(wide('.a:has(.b) :not(.c) { x: 1 }').length, 1);
  assert.equal(wide('.a:has(.b) :where(*, .c) { x: 1 }').length, 1);
  assert.equal(wide('html:has(.x) * { x: 1 }').length, 1);
});

test('the same rules with a subject to narrow on stay quiet', () => {
  assert.deepEqual(
    wide('.grid:has(> :nth-child(4)) > .cell:first-child { x: 1 }'),
    []
  );
  assert.deepEqual(wide('html:has([data-frame=inside]) .toast { x: 1 }'), []);
  assert.deepEqual(wide('.a:has(.b) > li { x: 1 }'), []);
  assert.deepEqual(wide('.a:has(.b) > [data-x] { x: 1 }'), []);
  assert.deepEqual(wide('.a:has(.b) :is(.c, .d > .e) { x: 1 }'), []);
});

test('a :has() in the subject itself is not this rule', () => {
  assert.deepEqual(
    wide('html:has(a[href^="#"]:hover) { scroll-behavior: smooth }'),
    []
  );
  assert.deepEqual(wide(':first-child:has(.b) { x: 1 }'), []);
});

test('a nested rule reads its parent: & after a :has() parent, its subject bare', () => {
  assert.equal(wide('.a:has(.b) { & > * { x: 1 } }').length, 1);
  assert.deepEqual(wide('.a:has(.b) { & > .c { x: 1 } }'), []);
  assert.deepEqual(wide('.a { & > * { x: 1 } }'), []);
});

test('in a component only a subject in :global() can be wide', () => {
  // svelte gives every scoped compound the component's class
  assert.deepEqual(wide('.a:has(.b) > * { x: 1 }', true), []);
  assert.deepEqual(
    wide(':global(body:has([data-covers-page])) .dock { x: 1 }', true),
    []
  );
  assert.equal(
    wide(':global(body:has(.x)) :global(*) { x: 1 }', true).length,
    1
  );
  assert.equal(
    wide(':global(.a:has(.b) > :first-child) { x: 1 }', true).length,
    1
  );
});

let root;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'has-rule-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});
const write = (file, text) => {
  const path = join(root, 'src', file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
const known = () => {
  for (const key of KNOWN.keys()) {
    const [file, tail] = key.split(' :: ');
    write(file, `.head${tail} { x: 1 }\n`);
  }
};

test('a tree with a wide rule fails, naming its file and line', () => {
  known();
  write(
    'lib/styles/grid.css',
    '.x { a: 1 }\n.grid:has(> :nth-child(4)) > :first-child { b: 2 }\n'
  );
  const { problems } = checkTree(join(root, 'src'));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^lib\/styles\/grid\.css:2: /);
});

test('a KNOWN rule passes, and a KNOWN entry that matches nothing fails', () => {
  known();
  assert.deepEqual(checkTree(join(root, 'src')).problems, []);
  const [first] = KNOWN.keys();
  rmSync(join(root, 'src', first.split(' :: ')[0]));
  const { problems } = checkTree(join(root, 'src'));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /matches nothing now/);
});

test('the gate run through a symlink checks the tree and fails on a wide rule', () => {
  known();
  write('lib/a.css', '.a:has(.b) > * { x: 1 }\n');
  const link = join(root, 'gate.mjs');
  symlinkSync(GATE, link);
  const run = spawnSync(process.execPath, [link, '--src', join(root, 'src')], {
    encoding: 'utf8',
  });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /lib\/a\.css:1/);
});
