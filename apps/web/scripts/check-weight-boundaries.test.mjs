/**
 * Tests for the code weight boundaries (Codex-4mxee.10.15). node:test, as the
 * other gates' suites: the thing under test is a plain `.mjs` CLI. Each case
 * writes a throwaway `src` tree and points `collectViolations` at it; the
 * must-catch cases are today's real violations, as the build had them before
 * part 10.15 (the org frame's `+layout.svelte:42` and `:58-59`, the platform
 * layouts, `OrgErrorBoundary.svelte:57`).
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

import {
  CLIENT_ZOD_SITES,
  collectViolations,
  dynamicMessageReads,
  staticImports,
} from './check-weight-boundaries.mjs';

let root;
const write = (rel, text) => {
  const file = join(root, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};
const found = (zodSites = {}) =>
  collectViolations({ srcRoot: root, zodSites }).violations.map(
    (v) => `${v.file}:${v.line} ${v.rule} ${v.text}`
  );

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'weight-boundaries-'));
  mkdirSync(join(root, 'routes'), { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("catches today's org frame: a page and the collections, statically", () => {
  write(
    'routes/_org/[slug]/+layout.svelte',
    `<script lang="ts">
  import PiecePeekHost from '$lib/components/piece/PiecePeekHost.svelte';
  import PiecePage from './(space)/content/[contentSlug]/+page.svelte';
  import type { PageData as PiecePageData } from './(space)/content/[contentSlug]/$types';
  import { invalidateCollection, loadSubscriptionFromServer, subscriptionCollection } from '$lib/collections';
  import { initProgressSync, cleanupProgressSync, forceSync } from '$lib/collections/progress-sync';
</script>`
  );
  assert.deepEqual(found(), [
    'routes/_org/[slug]/+layout.svelte:3 layout-page ./(space)/content/[contentSlug]/+page.svelte',
    'routes/_org/[slug]/+layout.svelte:5 layout-collections $lib/collections',
    'routes/_org/[slug]/+layout.svelte:6 layout-collections $lib/collections/progress-sync',
  ]);
});

test('lets a layout read them with import(), or name their types', () => {
  write(
    'routes/_org/[slug]/+layout.svelte',
    `<script lang="ts">
  import type { Collection } from '$lib/collections';
  import { type ProgressRow } from '$lib/collections/progress';
  // import PiecePage from './(space)/content/[contentSlug]/+page.svelte';
  const readPiecePage = async () => (await import('./(space)/content/[contentSlug]/+page.svelte')).default;
  const readCollections = () => import('$lib/collections');
  let sync: Promise<typeof import('$lib/collections/progress-sync')> | null = null;
</script>`
  );
  assert.deepEqual(found(), []);
});

test('reads every layout kind, a relative path into lib/collections, and a re-export; never a server layout or a page', () => {
  write(
    'routes/(platform)/account/+layout.ts',
    `export { invalidateCollection } from '../../../lib/collections';\n`
  );
  write(
    'routes/(platform)/+layout.js',
    `import '$lib/collections/progress-sync';\n`
  );
  write(
    'routes/(platform)/+layout.server.ts',
    `import { x } from '$lib/collections';\n`
  );
  write(
    'routes/(platform)/library/+page.svelte',
    `<script>import { useLiveQuery } from '$lib/collections';</script>`
  );
  assert.deepEqual(found(), [
    'routes/(platform)/+layout.js:1 layout-collections $lib/collections/progress-sync',
    'routes/(platform)/account/+layout.ts:1 layout-collections ../../../lib/collections',
  ]);
});

test("catches today's OrgErrorBoundary: the messages read by a variable key", () => {
  write(
    'lib/components/org/OrgErrorBoundary.svelte',
    `<script lang="ts">
  import * as m from '$paraglide/messages';
  const getMessage = (key: string) => {
    const fn = (m as Record<string, () => string>)[key];
    return fn ? fn() : key;
  };
</script>
<h1>{getMessage('org_error_not_found')}</h1>`
  );
  assert.deepEqual(found(), [
    'lib/components/org/OrgErrorBoundary.svelte:4 dynamic-messages m as',
  ]);
});

test('finds each dynamic form, and passes reads by name, arrow parameters named m, and comments', () => {
  const reads = (body) =>
    dynamicMessageReads(
      `import * as m from '$paraglide/messages';\n${body}`
    ).map((r) => r.text);
  assert.deepEqual(reads('const f = m[key];'), ['m[']);
  assert.deepEqual(reads('const all = { ...m };'), ['...m']);
  assert.deepEqual(reads('const keys = Object.keys(m);'), ['Object.keys(m)']);
  assert.deepEqual(reads('const words = m;'), ['= m;']);
  assert.deepEqual(reads(`{m[\`org_\${k}\`]()}`), ['m[']);
  assert.deepEqual(
    reads(
      `const a = m.org_error_go_back();
const b = { title: m.org_error_not_found };
const c = rows.map((m) => m.role).filter((m, i) => m && i);
// (m as Record<string, () => string>)[key]
/* m[key] */
<p>I'm here, m [sic]</p>`
    ),
    ['m [']
  );
  assert.deepEqual(
    dynamicMessageReads('const m = /x/.exec(s); m[1];'),
    [],
    'no namespace import, no rule'
  );
});

test('skips tests, stories and the compiled messages', () => {
  const bad = `import * as m from '$paraglide/messages';\nconst f = m[key];\n`;
  write('lib/a.test.ts', bad);
  write('lib/A.stories.svelte', `<script>${bad}</script>`);
  write('paraglide/messages.js', bad);
  write('lib/__tests__/b.ts', bad);
  assert.deepEqual(found(), []);
});

test('staticImports leaves out type-only imports and keeps a mixed one', () => {
  const paths = staticImports(`import type { A } from 'a';
import { type B, C } from 'b';
import { type D } from 'd';
import 'e';
export * from 'f';
export const g = 'from h';`).map((i) => i.path);
  assert.deepEqual(paths, ['b', 'e', 'f']);
});

test('client-zod: catches a browser file taking a value from the barrel or zod', () => {
  // Today's org frame before 10.17 (+layout.svelte took DEFAULT_CARD_STYLE).
  write(
    'routes/_org/[slug]/+layout.svelte',
    `<script lang="ts">
  import { DEFAULT_CARD_STYLE } from '@codex/validation';
</script>`
  );
  write(
    'lib/client-log.ts',
    `import { z } from 'zod';\nexport const s = z.object({});\n`
  );
  write('lib/mini.ts', `import * as z from 'zod/mini';\n`);
  write(
    'lib/again.ts',
    `export { gateSearchQuery } from '@codex/validation';\n`
  );
  assert.deepEqual(found(), [
    'lib/again.ts:1 client-zod @codex/validation',
    'lib/client-log.ts:1 client-zod zod',
    'lib/mini.ts:1 client-zod zod/mini',
    'routes/_org/[slug]/+layout.svelte:2 client-zod @codex/validation',
  ]);
});

test('client-zod: passes the zod-free entry, type-only imports, server files, tests and stories', () => {
  write(
    'lib/a.ts',
    `import { gateSearchQuery } from '@codex/validation/pure';\n`
  );
  write(
    'lib/b.ts',
    `import type { FrontSettings } from '@codex/validation';\n`
  );
  write(
    'lib/c.ts',
    `import { type CardStyle, type Lead } from '@codex/validation';\n`
  );
  write('lib/d.ts', `const v = await import('@codex/validation');\n`);
  const server = `import { z } from 'zod';\nimport { uuidSchema } from '@codex/validation';\n`;
  write('lib/server/e.ts', server);
  write('lib/remote/f.remote.ts', server);
  write('routes/g/+page.server.ts', server);
  write('routes/api/h/+server.ts', server);
  write('hooks.server.ts', server);
  write('lib/i.test.ts', server);
  write('lib/J.stories.svelte', `<script>${server}</script>`);
  assert.deepEqual(found(), []);
});

test('client-zod: a named parse site may take a schema; a named file that takes none fails', () => {
  write(
    'lib/slug-field.ts',
    `import { createSlugSchema } from '@codex/validation';\n`
  );
  write(
    'lib/moved-on.ts',
    `import { gateSearchQuery } from '@codex/validation/pure';\n`
  );
  assert.deepEqual(
    found({
      'lib/slug-field.ts': 'checks a slug as it is typed',
      'lib/moved-on.ts': 'used to parse',
      'lib/gone.ts': 'deleted since',
    }),
    [
      'lib/moved-on.ts:0 client-zod-stale named in CLIENT_ZOD_SITES but takes no schema (or is gone)',
      'lib/gone.ts:0 client-zod-stale named in CLIENT_ZOD_SITES but takes no schema (or is gone)',
    ]
  );
});

test('client-zod: every named parse site gives its reason', () => {
  const entries = Object.entries(CLIENT_ZOD_SITES);
  assert.ok(entries.length > 0);
  for (const [file, reason] of entries) {
    assert.ok(reason.split(' ').length >= 3, `${file} needs a reason`);
  }
});

test('the CLI fails on a violation and passes a clean tree, run through a symlink', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const link = join(root, 'linked-check.mjs');
  symlinkSync(join(here, 'check-weight-boundaries.mjs'), link);
  const run = spawnSync(process.execPath, [link], { encoding: 'utf8' });
  // The real tree: this suite runs where the app's own src is clean.
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^OK: no layout imports a page/);
});
