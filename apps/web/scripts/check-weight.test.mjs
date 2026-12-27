/**
 * Tests for the code weight check (Codex-4mxee.10.15). node:test, as the
 * other gates' suites. Each case writes a throwaway "build": a client
 * manifest, Kit's route table and the chunk files, shaped as a real
 * SvelteKit build writes them (the frame is node 23, the root layout node 0),
 * and a budgets file. The must-catch case is the one the brief names: a
 * PLANTED extra static import pushes a place over its cap.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

import {
  brotliSizer,
  measure,
  parseRouteTable,
  resolvePlace,
  toKb,
  verdict,
} from './check-weight.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const NODE = (n) => `.svelte-kit/generated/client-optimized/nodes/${n}.js`;
const APP = '.svelte-kit/generated/client-optimized/app.js';
const START =
  '../../node_modules/.pnpm/@sveltejs+kit@2.55.0/node_modules/@sveltejs/kit/src/runtime/client/entry.js';

// Kit's route table as it writes it: `~` a server load, holes for no layout or error.
const ROUTE_TABLE = `import * as client_hooks from '../../../src/hooks.client.ts';
export const nodes = [() => import('./nodes/0')];
export const server_loads = [0,23];
export const dictionary = {
		"/(platform)": [~47,[3],[4]],
		"/_org/[slug]/(space)": [~78,[23],[24,25]],
		"/_org/[slug]/(space)/[kind=kind]": [~79,[23],[24,25]],
		"/_org/[slug]/(space)/new": [~93,[23],[24,25]],
		"/_org/[slug]/(space)/content/[contentSlug]": [~83,[23],[24,25,26]],
		"/_org/[slug]/(space)/docs/[...rest]": [84,[23],[,25]]
	};

export const hooks = {
	reroute: (() => {})
};
`;

/** Text of about `kb` kB that brotli cannot shrink much: random hex. */
const noise = (kb, seed) => {
  let x = seed * 2654435761;
  let out = '';
  while (out.length < kb * 2048) {
    x = (x * 1103515245 + 12345) >>> 0;
    out += x.toString(16);
  }
  return `export const n${seed} = "${out}";\n`;
};

let root;
const write = (rel, text) => {
  const file = join(root, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

/** A small build: entries, the root layout, the frame, three pages, a lazy piece page and a heavy chunk. */
function build({ plant = false } = {}) {
  const chunk = (file, kb, seed, extra = {}) => {
    write(`.svelte-kit/output/client/${file}`, noise(kb, seed));
    return { file, ...extra };
  };
  const manifest = {
    [START]: chunk('_app/immutable/entry/start.js', 4, 1, {
      isEntry: true,
      imports: ['_shared.js'],
    }),
    [APP]: chunk('_app/immutable/entry/app.js', 4, 2, {
      isEntry: true,
      imports: ['_shared.js'],
    }),
    '_shared.js': chunk('_app/immutable/chunks/shared.js', 10, 3),
    [NODE(0)]: chunk('_app/immutable/nodes/0.js', 2, 4, {
      isEntry: true,
      imports: ['_shared.js'],
      css: ['_app/immutable/assets/0.css'],
    }),
    [NODE(23)]: chunk('_app/immutable/nodes/23.js', 8, 5, {
      isEntry: true,
      imports: ['_shared.js'],
      dynamicImports: [NODE(83)],
      css: ['_app/immutable/assets/frame.css'],
    }),
    [NODE(78)]: chunk('_app/immutable/nodes/78.js', 6, 6, {
      isEntry: true,
      imports: ['_shared.js'],
    }),
    [NODE(79)]: chunk('_app/immutable/nodes/79.js', 3, 7, {
      isEntry: true,
      imports: plant ? ['_shared.js', '_heavy.js'] : ['_shared.js'],
      css: ['_app/immutable/assets/frame.css'],
    }),
    [NODE(93)]: chunk('_app/immutable/nodes/93.js', 2, 8, {
      isEntry: true,
      imports: ['_shared.js'],
    }),
    [NODE(83)]: chunk('_app/immutable/nodes/83.js', 12, 9, {
      isEntry: true,
      imports: ['_shared.js', '_heavy.js'],
    }),
    '_heavy.js': chunk('_app/immutable/chunks/heavy.js', 20, 10),
  };
  write('.svelte-kit/output/client/_app/immutable/assets/0.css', noise(1, 11));
  write(
    '.svelte-kit/output/client/_app/immutable/assets/frame.css',
    noise(2, 12)
  );
  write(
    '.svelte-kit/output/client/.vite/manifest.json',
    JSON.stringify(manifest)
  );
  write(APP, ROUTE_TABLE);
  return manifest;
}

function budgetsFile(caps, shared) {
  const budget = (places, limit) => ({
    limit,
    unit: 'kB',
    better: 'lower',
    blocks: true,
    today: 't',
    reason: 'r',
    places,
    readers: ['weight check (Codex-4mxee.10.15)'],
  });
  return {
    budgets: {
      'script.perPlaceKb': budget(
        caps.script,
        Math.max(...Object.values(caps.script))
      ),
      'style.perPlaceKb': budget(
        caps.style,
        Math.max(...Object.values(caps.style))
      ),
      'script.sharedKb': { ...budget(undefined, shared), places: undefined },
    },
  };
}

const PLACES = ['/', '/watch', '/new'];
const OUT = () => join(root, '.svelte-kit/output/client');
const measureBuild = () =>
  measure({
    manifest: JSON.parse(
      readFileSync(join(OUT(), '.vite/manifest.json'), 'utf8')
    ),
    routes: parseRouteTable(readFileSync(join(root, APP), 'utf8')),
    places: PLACES,
    sizeOf: brotliSizer(OUT()),
  });
/** One built file's size, as the check counts it. */
const size = (f) =>
  zlib.brotliCompressSync(readFileSync(join(OUT(), '_app/immutable', f)), {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 },
  }).length;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'weight-check-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('the route table: each route, its layouts after the root, its page; `~` and holes read', () => {
  const routes = parseRouteTable(ROUTE_TABLE);
  assert.deepEqual(routes.get('/_org/[slug]/(space)'), {
    leaf: 78,
    layouts: [0, 23],
  });
  assert.deepEqual(routes.get('/(platform)'), { leaf: 47, layouts: [0, 3] });
  assert.deepEqual(routes.get('/_org/[slug]/(space)/docs/[...rest]'), {
    leaf: 84,
    layouts: [0, 23],
  });
  assert.throws(
    () => parseRouteTable(ROUTE_TABLE.replace('[~47,', '[alert(1),')),
    /more than a literal/
  );
});

test('a place finds its route as the router would: static over a parameter, a rest last', () => {
  const routes = parseRouteTable(ROUTE_TABLE);
  assert.equal(resolvePlace('/', routes), '/_org/[slug]/(space)');
  assert.equal(
    resolvePlace('/watch', routes),
    '/_org/[slug]/(space)/[kind=kind]'
  );
  assert.equal(resolvePlace('/new', routes), '/_org/[slug]/(space)/new');
  assert.equal(
    resolvePlace('/content/morning-somatic-flow', routes),
    '/_org/[slug]/(space)/content/[contentSlug]'
  );
  assert.equal(
    resolvePlace('/docs/a/b', routes),
    '/_org/[slug]/(space)/docs/[...rest]'
  );
  assert.equal(resolvePlace('/nowhere/at/all', routes), null);
});

test('a route that ends at the path beats one that goes on with nothing, in either order', () => {
  const page = { leaf: 1, layouts: [0] };
  const among = (...ids) =>
    new Map(ids.map((id) => [`/_org/[slug]${id}`, page]));
  for (const [place, ends, goesOn] of [
    // A page for a lost address, beside the front page: the front page was
    // weighed as the lost one, which holds next to nothing.
    ['/', '/(space)', '/(space)/[...lost=address]'],
    ['/docs', '/(space)/docs', '/(space)/docs/[...rest]'],
    ['/docs', '/(space)/docs', '/(space)/docs/[[page]]'],
  ]) {
    assert.equal(
      resolvePlace(place, among(ends, goesOn)),
      `/_org/[slug]${ends}`,
      `${place}: ${ends} first`
    );
    assert.equal(
      resolvePlace(place, among(goesOn, ends)),
      `/_org/[slug]${ends}`,
      `${place}: ${goesOn} first`
    );
  }
  // What only the one that goes on can draw is still its own.
  assert.equal(
    resolvePlace(
      '/nowhere/at/all',
      among('/(space)', '/(space)/[...lost=address]')
    ),
    '/_org/[slug]/(space)/[...lost=address]'
  );
  // And a page named after a rest is more than the rest alone.
  assert.equal(
    resolvePlace('/a/end', among('/[...rest]', '/[...rest]/end')),
    '/_org/[slug]/[...rest]/end'
  );
});

test('a place counts its static closure once, each file brotli 5, and its styles; never a dynamic import', () => {
  build();
  const m = measureBuild();
  const common = [
    'entry/start.js',
    'entry/app.js',
    'chunks/shared.js',
    'nodes/0.js',
    'nodes/23.js',
  ].reduce((n, f) => n + size(f), 0);
  assert.equal(m.places['/watch'].script, common + size('nodes/79.js'));
  assert.equal(m.places['/watch'].scriptFiles, 6);
  // frame.css is listed by the frame and the page: counted once.
  assert.equal(
    m.places['/watch'].style,
    size('assets/0.css') + size('assets/frame.css')
  );
  // The piece page is the frame's dynamic import: on no place.
  assert.equal(m.places['/'].script, common + size('nodes/78.js'));
  assert.equal(m.shared.script, common);
  assert.equal(m.shared.scriptFiles, 5);
});

test('fails on a PLANTED extra import that takes a place past its cap, and passes without it', () => {
  build();
  const today = measureBuild();
  const caps = {
    script: Object.fromEntries(
      PLACES.map((p) => [p, toKb(today.places[p].script)])
    ),
    style: Object.fromEntries(
      PLACES.map((p) => [p, toKb(today.places[p].style)])
    ),
  };
  const file = budgetsFile(caps, toKb(today.shared.script));
  assert.deepEqual(
    verdict(file, today),
    [],
    'at its own numbers, every place passes'
  );

  // The plant: Watch's page imports the heavy chunk statically.
  rmSync(join(root, '.svelte-kit'), { recursive: true });
  build({ plant: true });
  const planted = measureBuild();
  const failures = verdict(file, planted);
  assert.equal(failures.length, 1);
  assert.match(
    failures[0],
    /^script\.perPlaceKb: \/watch sends \d+ kB of script, over its \d+ kB$/
  );
});

test('fails a shared script past its limit, a place not measured, and a missing budget', () => {
  build();
  const m = measureBuild();
  const caps = {
    script: { '/': 9999, '/watch': 9999, '/new': 9999, '/you': 9999 },
    style: { '/': 99 },
  };
  const failures = verdict(budgetsFile(caps, toKb(m.shared.script) - 1), m);
  assert.deepEqual(
    failures.map((f) => f.replace(/\d+ kB/g, 'N kB')),
    [
      'script.perPlaceKb: /you was not measured',
      'script.sharedKb: every place shares N kB of script, over its N kB',
    ]
  );
  assert.deepEqual(verdict({ budgets: {} }, m), [
    'script.perPlaceKb is missing from the budgets file',
    'style.perPlaceKb is missing from the budgets file',
    'script.sharedKb is missing from the budgets file',
  ]);
});

function cli(args) {
  const link = join(
    mkdtempSync(join(tmpdir(), 'weight-cli-')),
    'linked-check.mjs'
  );
  symlinkSync(join(here, 'check-weight.mjs'), link);
  return spawnSync(process.execPath, [link, '--root', root, ...args], {
    encoding: 'utf8',
  });
}

test('the CLI fails closed with no build, fails over a cap, passes under it (run through a symlink)', () => {
  const none = cli([]);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /is missing\. It reads the PRODUCTION build/);

  build();
  const m = measureBuild();
  const caps = (extra) => ({
    script: Object.fromEntries(
      PLACES.map((p) => [p, toKb(m.places[p].script) + extra])
    ),
    style: Object.fromEntries(
      PLACES.map((p) => [p, toKb(m.places[p].style) + extra])
    ),
  });
  write(
    'src/lib/perf/budgets.json',
    JSON.stringify(budgetsFile(caps(0), toKb(m.shared.script)))
  );
  const pass = cli([]);
  assert.equal(pass.status, 0, pass.stderr);
  assert.match(pass.stdout, /OK: 3 places within their script and style caps/);

  write(
    'src/lib/perf/budgets.json',
    JSON.stringify(budgetsFile(caps(-1), toKb(m.shared.script)))
  );
  const over = cli([]);
  assert.equal(over.status, 1);
  assert.match(over.stderr, /Weight check: 6 over its budget/);
});
