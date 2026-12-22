/**
 * Tests for the message words check (Codex-4mxee.10.16). node:test, as the
 * other gates' suites. Each case writes throwaway compiled catalogues in the
 * two shapes the check reads: Paraglide 1.x (`messages.js` exports one
 * function per message) and 3.x (`messages.js` re-exports per-message modules
 * and the `m` namespace).
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  compareCatalogues,
  loadCatalogue,
  paramsByKey,
} from './check-message-words.mjs';

const SCRIPT = join(
  dirname(fileURLToPath(import.meta.url)),
  'check-message-words.mjs'
);

const SOURCE = {
  greeting: 'Hello',
  welcome: 'Welcome to {orgName}',
  count: '{count} items',
};

let root;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'message-words-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const write = (rel, text) => {
  const file = join(root, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

/** A 1.x-shaped catalogue: one function per message, exported from messages.js. */
function writeOld(dir, bodies) {
  write(`${dir}/package.json`, '{"type":"module"}');
  write(
    `${dir}/messages.js`,
    Object.entries(bodies)
      .map(([key, body]) => `export const ${key} = (params = {}) => ${body};`)
      .join('\n')
  );
  return join(root, dir);
}

/** A 3.x-shaped catalogue: a module per message, `export * as m` from messages.js. */
function writeNew(dir, bodies) {
  write(`${dir}/package.json`, '{"type":"module"}');
  for (const [key, body] of Object.entries(bodies))
    write(
      `${dir}/messages/${key}.js`,
      `export const ${key} = (i = {}) => ${body};`
    );
  write(
    `${dir}/messages/_index.js`,
    Object.keys(bodies)
      .map((key) => `export * from './${key}.js';`)
      .join('\n')
  );
  write(
    `${dir}/messages.js`,
    "export * from './messages/_index.js';\nexport * as m from './messages/_index.js';\n"
  );
  return join(root, dir);
}

const OLD = {
  greeting: '`Hello`',
  welcome: `\`Welcome to \${params.orgName}\``,
  count: `\`\${params.count} items\``,
};
const NEW = {
  greeting: '`Hello`',
  welcome: `\`Welcome to \${i?.orgName}\``,
  count: `\`\${i?.count} items\``,
};
const params = paramsByKey(SOURCE);

test('the same words in both shapes: no difference, every param run called', async () => {
  const oldFns = await loadCatalogue(writeOld('old', OLD));
  const newFns = await loadCatalogue(writeNew('new', NEW));
  assert.deepEqual([...newFns.keys()].sort(), ['count', 'greeting', 'welcome']);
  const { diffs, calls } = compareCatalogues(oldFns, newFns, params);
  assert.deepEqual(diffs, []);
  assert.equal(calls, 5); // greeting once, welcome and count as a string and as a number
});

test('a planted change to one message fails, naming that key only', async () => {
  const oldFns = await loadCatalogue(writeOld('old', OLD));
  const newFns = await loadCatalogue(
    writeNew('new', { ...NEW, welcome: `\`Welcome, \${i?.orgName}\`` })
  );
  const { diffs } = compareCatalogues(oldFns, newFns, params);
  assert.deepEqual([...new Set(diffs.map((d) => d.key))], ['welcome']);
  assert.equal(diffs.length, 2);
});

test('a number written differently fails on the number run only', async () => {
  const oldFns = await loadCatalogue(writeOld('old', OLD));
  const newFns = await loadCatalogue(
    writeNew('new', {
      ...NEW,
      count: `\`\${typeof i?.count === 'number' ? i.count.toFixed(1) : i?.count} items\``,
    })
  );
  const { diffs } = compareCatalogues(oldFns, newFns, params);
  assert.equal(diffs.length, 1);
  assert.match(diffs[0].why, /"count":7/);
});

test('a key missing from either side fails', async () => {
  const oldFns = await loadCatalogue(writeOld('old', OLD));
  const newFns = await loadCatalogue(
    writeNew('new', { welcome: NEW.welcome, count: NEW.count })
  );
  const { diffs } = compareCatalogues(oldFns, newFns, params);
  assert.deepEqual(diffs, [
    { key: 'greeting', why: 'missing from the new catalogue' },
  ]);
});

test('a message that throws fails', async () => {
  const oldFns = await loadCatalogue(writeOld('old', OLD));
  const newFns = await loadCatalogue(
    writeNew('new', {
      ...NEW,
      greeting: "(() => { throw new Error('no locale'); })()",
    })
  );
  const { diffs } = compareCatalogues(oldFns, newFns, params);
  assert.equal(diffs.length, 1);
  assert.match(diffs[0].why, /threw no locale/);
});

test('the CLI exits 0 on the same words and 1 on a plant', () => {
  write('en.json', JSON.stringify(SOURCE));
  const oldDir = writeOld('old', OLD);
  const same = writeNew('same', NEW);
  const planted = writeNew('planted', { ...NEW, greeting: '`Hello!`' });
  const run = (newDir) =>
    spawnSync(
      process.execPath,
      [
        SCRIPT,
        '--old',
        oldDir,
        '--new',
        newDir,
        '--messages',
        join(root, 'en.json'),
      ],
      { encoding: 'utf8' }
    );
  const ok = run(same);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /3 keys, 5 calls, every output identical/);
  const bad = run(planted);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /greeting: with \{\}: old "Hello", new "Hello!"/);
});
