/**
 * Tests for the side-panel rule (Org Home part 10.18, Codex-4mxee.10.18).
 *
 * node:test, as for the other web gates. Each hand-built panel is shown to
 * fire, and its near misses to stay quiet. The tree cases write a throwaway
 * `src/`; the real one is never touched. The gate runs once through a
 * symlink, as CI runs it.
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
  checkTree,
  claimsIn,
  inScope,
  panelRules,
} from './check-side-panel.mjs';

const GATE = fileURLToPath(new URL('./check-side-panel.mjs', import.meta.url));
const found = (css, svelte = false) =>
  panelRules(svelte ? `<div></div><style>${css}</style>` : css, {
    svelte,
  }).map((r) => `${r.why} ${r.selector}`);

/** 807a97b46's library page, its panel CSS cut down to what built it. */
const OLD_LIBRARY = `<div class="lb"></div>
<style>
  @media (--breakpoint-xl) {
    .lb[data-tools] {
      grid-template-columns: minmax(0, 1fr) var(--container-drawer);
      column-gap: var(--space-8);
    }
    .lb-panel {
      position: sticky;
      inset-block-start: 0;
      block-size: 100dvh;
      overflow-y: auto;
    }
  }
</style>
`;

test("807a97b46's library panel fires twice: its column and its panel", () => {
  assert.deepEqual(
    found(OLD_LIBRARY.replace(/^.*?<style>|<\/style>\s*$/gs, '')),
    ['column .lb[data-tools]', 'panel .lb-panel']
  );
  assert.equal(panelRules(OLD_LIBRARY, { svelte: true }).length, 2);
});

test('a drawer column fires in any grid shorthand', () => {
  assert.equal(
    found('.a { grid: auto / 1fr var(--container-drawer) }').length,
    1
  );
  assert.equal(
    found('.a { grid-template: "m p" / 1fr var(--container-drawer) }').length,
    1
  );
  assert.equal(
    found('.a { grid-auto-columns: var(--container-drawer) }').length,
    1
  );
});

test('the drawer width outside a grid column stays quiet (Up next, the dialog)', () => {
  assert.deepEqual(
    found('.p { inline-size: min(var(--container-drawer), 100%) }'),
    []
  );
  assert.deepEqual(found('.d { max-width: var(--container-drawer) }'), []);
  assert.deepEqual(
    found('.g { grid-template-columns: 1fr var(--space-8) }'),
    []
  );
});

test('a sticky full-height panel fires in each unit, nested or split', () => {
  for (const unit of [
    '100dvh',
    '100vh',
    '100svh',
    '100lvh',
    'calc(100dvh - 4rem)',
  ])
    assert.equal(
      found(`.p { position: sticky; block-size: ${unit} }`).length,
      1,
      unit
    );
  assert.equal(found('.p { position: sticky; max-height: 100dvh }').length, 1);
  assert.equal(
    found('.p { position: sticky; @media (--xl) { block-size: 100dvh } }')
      .length,
    1
  );
  // split between a base rule and a media rule: one element, one panel
  assert.deepEqual(
    found(
      '.p { position: sticky } @media (--xl) { .p { block-size: 100dvh } }'
    ),
    ['panel .p']
  );
});

test("a sticky bar, or a tall block that isn't sticky, stays quiet", () => {
  assert.deepEqual(
    found('.lb-bar { position: sticky; inset-block-start: 0 }'),
    []
  );
  assert.deepEqual(
    found('.fr { min-block-size: calc(100svh - var(--fr-peek, 0px)) }'),
    []
  );
  assert.deepEqual(
    found('.a { position: sticky } .b { block-size: 100dvh }'),
    []
  );
});

test('the scope is the org routes and the components, less the layout and the editors', () => {
  assert.equal(
    inScope('routes/_org/[slug]/(space)/library/+page.svelte'),
    true
  );
  assert.equal(inScope('lib/components/kinds/KindView.svelte'), true);
  assert.equal(
    inScope('lib/components/layout/SidePanelPage/SidePanelPage.svelte'),
    false
  );
  assert.equal(inScope('lib/components/studio/Sidebar.svelte'), false);
  assert.equal(
    inScope('lib/components/page-builder/editor/BuilderShell.svelte'),
    false
  );
  assert.equal(inScope('routes/_org/[slug]/studio/+layout.svelte'), false);
  assert.equal(inScope('routes/(platform)/account/+page.svelte'), false);
});

test('a claim fires in code, not in a comment', () => {
  assert.deepEqual(
    claimsIn(
      "import { claimSidePanel } from './x';\nclaimSidePanel(() => true);"
    ),
    [1, 2]
  );
  assert.deepEqual(
    claimsIn(
      "// claimSidePanel is the layout's\n/* claimSidePanel */\n<!-- claimSidePanel -->"
    ),
    []
  );
  assert.deepEqual(claimsIn("const u = 'https://x';\nclaimSidePanel(f);"), [2]);
});

let root;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'side-panel-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});
const write = (file, text) => {
  const path = join(root, 'src', file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
const LAYOUT_FILES = () => {
  write(
    'lib/components/layout/SidePanelPage/SidePanelPage.svelte',
    OLD_LIBRARY
  );
  write(
    'lib/components/layout/SidePanelPage/side-panel.svelte.ts',
    'export function claimSidePanel() {}\n'
  );
};

test('a hand-built panel fails the tree, naming its file and line', () => {
  LAYOUT_FILES();
  write('routes/_org/[slug]/(space)/library/+page.svelte', OLD_LIBRARY);
  const { problems } = checkTree(join(root, 'src'));
  assert.equal(problems.length, 2);
  assert.match(
    problems[0],
    /^routes\/_org\/\[slug\]\/\(space\)\/library\/\+page\.svelte:5: /
  );
  assert.match(problems[1], /:11: "\.lb-panel" is a sticky panel/);
});

test('the same CSS in the layout, the studio or the page builder passes', () => {
  LAYOUT_FILES();
  write('lib/components/studio/Rail.svelte', OLD_LIBRARY);
  write('routes/_org/[slug]/studio/+layout.svelte', OLD_LIBRARY);
  write('lib/components/page-builder/editor/Shell.svelte', OLD_LIBRARY);
  write('lib/components/kinds/KindView.svelte', '<div></div>\n');
  assert.deepEqual(checkTree(join(root, 'src')).problems, []);
});

test('a claim outside the layout fails; a test of it does not', () => {
  LAYOUT_FILES();
  write(
    'lib/components/kinds/KindView.svelte',
    '<script>\n  claimSidePanel(() => true);\n</script>\n'
  );
  write(
    'lib/components/layout/SidePanelPage/side-panel.test.ts',
    'claimSidePanel(f);\n'
  );
  write('lib/components/kinds/__tests__/kind.test.ts', 'claimSidePanel(f);\n');
  const { problems } = checkTree(join(root, 'src'));
  assert.equal(problems.length, 1);
  assert.match(
    problems[0],
    /^lib\/components\/kinds\/KindView\.svelte:2: uses claimSidePanel/
  );
});

test('the gate run through a symlink fails on a hand-built panel, and on an empty tree', () => {
  LAYOUT_FILES();
  write('lib/components/kinds/KindView.svelte', OLD_LIBRARY);
  const link = join(root, 'gate.mjs');
  symlinkSync(GATE, link);
  const run = spawnSync(process.execPath, [link, '--src', join(root, 'src')], {
    encoding: 'utf8',
  });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /lib\/components\/kinds\/KindView\.svelte:5/);

  mkdirSync(join(root, 'empty'));
  const none = spawnSync(
    process.execPath,
    [link, '--src', join(root, 'empty')],
    {
      encoding: 'utf8',
    }
  );
  assert.equal(none.status, 1);
  assert.match(none.stderr, /read 0 files/);
});
