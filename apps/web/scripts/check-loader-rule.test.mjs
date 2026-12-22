/**
 * Tests for the loader rule (Org Home part 10.14, Codex-4mxee.10.14).
 *
 * node:test, as for the other web gates: the thing under test is a plain
 * `.mjs` CLI. Wired via `pnpm --filter web run check:loader-rule:test` and a
 * self-test step in static_analysis.yml.
 *
 * Each case writes a throwaway `src/` tree. The real tree is never touched.
 * Every rule is shown to fire on a minimal bad load and to stay quiet on the
 * good one beside it; the two shapes the rule exists for (`/topics/<slug>`
 * and `/new` before part 10.10, which returned a helper that awaited every
 * read) are written out as they were.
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
  argsOf,
  HOLDS_FRAME,
  loaderFiles,
  measure,
  placeOf,
  problemsOf,
} from './check-loader-rule.mjs';

const GATE = fileURLToPath(new URL('./check-loader-rule.mjs', import.meta.url));
const ORG = 'src/routes/_org/[slug]';

let root;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'loader-rule-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function write(relPath, content) {
  const full = join(root, relPath);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
  return full;
}

/** A page load under the org's space group. */
const page = (place, body) =>
  write(`${ORG}/(space)/${place}/+page.server.ts`, body);

const budgets = (places, limit = 22) => ({
  budgets: { 'workerCalls.perPlace': { limit, places } },
});

/** The problems for the loads in the throwaway tree. */
function problems(places = {}, holds = new Map()) {
  const measured = loaderFiles(join(root, ORG)).map(measure);
  return problemsOf(measured, budgets(places), holds);
}

const rule = (list) => list.map((p) => p.split(':')[0]);

// --- frame-first -----------------------------------------------------------

test('a load that awaits two reads and streams none holds its frame back', () => {
  const file = page(
    'held',
    `export const load = async ({ locals }) => {
  const org = await readPlace(locals);
  const [a, b] = await Promise.all([api.content.list(org.id), api.org.stats(org.id)]);
  return { a, b };
};`
  );
  assert.deepEqual(
    { waits: measure(file).waits, streams: measure(file).streams },
    { waits: 2, streams: 0 }
  );
  assert.deepEqual(rule(problems({ '/held': 2 })), ['frame-first']);
});

test('the same load streaming one part sends its frame first', () => {
  page(
    'framed',
    `export const load = async ({ locals }) => {
  const org = await readPlace(locals);
  const [a, b] = await Promise.all([api.content.list(org.id), api.org.stats(org.id)]);
  return { a, b, more: api.content.more(org.id).catch(() => null) };
};`
  );
  assert.deepEqual(problems({ '/framed': 3 }), []);
});

test('a streamed part is found by a bound name, a settle call or a nested object', () => {
  const bound = page(
    'bound',
    `export const load = async () => {
  const later = api.org.creators('x').then((r) => r.items);
  const a = await api.content.list('x');
  const b = await api.org.stats('x');
  return { a, b, later };
};`
  );
  const nested = page(
    'nested',
    `export const load = async () => {
  const a = await api.content.list('x');
  const b = await api.org.stats('x');
  return { a, b, sets: { rest: settle(api.org.creators('x')) } };
};`
  );
  assert.equal(measure(bound).streams, 1);
  assert.equal(measure(nested).streams, 1);
});

test('one awaited read is allowed, and the org read every place makes is not counted', () => {
  const file = page(
    'one',
    `export const load = async (event) => {
  const { user } = await event.parent();
  const org = await readPlaceOrg(event);
  const items = await api.content.list(org.id);
  return { items, user };
};`
  );
  assert.equal(measure(file).waits, 1);
  assert.deepEqual(problems({ '/one': 1 }), []);
});

test('fails the shape /topics/<slug> and /new had before part 10.10: a returned helper that awaits every read', () => {
  write(
    'src/lib/server/topic-page.ts',
    `export async function loadTopicPage({ api, org }) {
  const [topics, content, people, access] = await Promise.all([
    api.content.getPublicCategories(org.id),
    api.content.getPublicContent({ orgId: org.id }),
    api.org.getPublicCreators(org.slug),
    api.access.getUserLibrary(),
  ]);
  return { topics, content, people, access };
}`
  );
  write(
    'src/lib/server/new-since-page.ts',
    `export const loadNewSincePage = async (api, orgId, now) => {
  const since = await api.account.recordOrgVisit(orgId);
  const [content, bought] = await Promise.all([
    api.content.getPublicContent({ orgId, publishedAfter: since }),
    api.account.getPurchaseHistory(),
  ]);
  return { since, content, bought, now };
};`
  );
  page(
    'topics/[topicSlug]',
    `import { readPlace } from '$lib/server/org-place';
import { loadTopicPage } from '$lib/server/topic-page';
export const load = async (event) => {
  const { api, org } = await readPlace(event);
  return loadTopicPage({ api, org });
};`
  );
  page(
    'new',
    `import { loadNewSincePage } from '$lib/server/new-since-page';
export const load = async (event) => {
  const { api, org } = await readPlace(event);
  return loadNewSincePage(api, org.id, new Date());
};`
  );
  const found = problems({ '/topics/[topicSlug]': 4, '/new': 3 });
  assert.deepEqual(
    found.map((p) => p.split(' waits')[0]),
    ['frame-first: /new', 'frame-first: /topics/[topicSlug]']
  );
  assert.match(found[1], /waits on 4 reads and streams none/);
});

test('a load named in HOLDS_FRAME may hold its frame, and fails once it no longer does', () => {
  page(
    'chain',
    `export const load = async () => {
  const course = await api.access.courseBySlug('x');
  const offer = await api.courses.offer(course.id);
  return { course, offer };
};`
  );
  const holds = new Map([['/chain', 'a chain: the course, then its offer']]);
  assert.deepEqual(problems({ '/chain': 2 }, holds), []);

  // The same place fixed, in a fresh tree (a census parses each path once).
  rmSync(root, { recursive: true, force: true });
  root = mkdtempSync(join(tmpdir(), 'loader-rule-'));
  page(
    'chain',
    `export const load = async () => {
  const course = await api.access.courseBySlug('x');
  return { course, offer: api.courses.offer(course.id).catch(() => null) };
};`
  );
  assert.deepEqual(
    problems({ '/chain': 2 }, holds).map((p) => p.split(' no longer')[0]),
    ['frame-first: /chain']
  );
});

test('every real HOLDS_FRAME entry gives a one-line reason', () => {
  assert.ok(HOLDS_FRAME.size > 0);
  for (const [place, why] of HOLDS_FRAME) {
    assert.match(place, /^\//, place);
    assert.ok(why.split(/\s+/).length >= 6 && !why.includes('\n'), place);
  }
});

// --- calls -----------------------------------------------------------------

test('counts the distinct reads a load can make, through its helpers, re-exports and remote functions', () => {
  write(
    'src/lib/server/reads.ts',
    `export async function readA(api, id) {
  return Promise.all([api.content.list(id), api.content.list(id), api.org.stats(id)]);
}
export async function neverCalled(api) {
  return api.admin.everything();
}`
  );
  write(
    'src/lib/server/request-reads.ts',
    `export function requestApi(event) {
  return { org: { stats: () => event.api.org.memoised() } };
}`
  );
  write(
    `${ORG}/(space)/reads/helper.ts`,
    "export { readA } from '$lib/server/reads';\nexport { getThing } from '$lib/remote/thing.remote';\n"
  );
  const file = page(
    'reads',
    `import { requestApi } from '$lib/server/request-reads';
import { readA, getThing } from './helper';
const local = (api) => api.tiers.list('x');
export const load = async (event) => {
  const api = requestApi(event);
  const [a, thing] = await Promise.all([readA(api, 'x'), getThing({ id: 'x' })]);
  return { a, thing, tiers: [1].map(() => local(api)) };
};`
  );
  assert.deepEqual(measure(file).reads, [
    'content.list',
    'org.stats',
    'remote:getThing',
    'tiers.list',
  ]);
});

// Part 10.11: swapping `parent()` for `readPlaceOrg` (part 10.8's pattern)
// charged the place one read, the org read `parent()`'s layout makes unseen.
test('the org read through org-place counts as parent() does: not at all; the same read made by the place counts', () => {
  write(
    'src/lib/server/org-place.ts',
    `async function orgOf(api, slug) {
  return api.org.getPublicInfo(slug);
}
export async function readPlaceOrg(event) {
  const org = await orgOf(event.api, event.params.slug);
  return org ?? (await event.parent()).org;
}
export async function readPlace(event) {
  const org = await orgOf(event.api, event.params.slug);
  return { org, inside: await event.api.org.isFollowing(org.id) };
}`
  );
  const byParent = page(
    'by-parent',
    `export const load = async ({ parent, api }) => {
  const { org } = await parent();
  return { piece: await api.content.list(org.id) };
};`
  );
  const byPlace = page(
    'by-place',
    `import { readPlaceOrg } from '$lib/server/org-place';
export const load = async (event) => {
  const org = await readPlaceOrg(event);
  return { piece: await event.api.content.list(org.id) };
};`
  );
  const inside = page(
    'inside',
    `import { readPlace } from '$lib/server/org-place';
export const load = async (event) => {
  const { org } = await readPlace(event);
  return { piece: await event.api.content.list(org.id) };
};`
  );
  const itsOwn = page(
    'its-own',
    `import { readPlaceOrg } from '$lib/server/org-place';
export const load = async (event) => {
  const org = await readPlaceOrg(event);
  const info = await event.api.org.getPublicInfo(event.params.slug);
  return { info, piece: await event.api.content.list(org.id) };
};`
  );
  assert.deepEqual(measure(byParent).reads, ['content.list']);
  assert.deepEqual(measure(byPlace).reads, ['content.list']);
  // The inside check is more than the org read: it counts.
  assert.deepEqual(measure(inside).reads, ['content.list', 'org.isFollowing']);
  assert.deepEqual(measure(itsOwn).reads, [
    'content.list',
    'org.getPublicInfo',
  ]);
});

test('a load over its cap fails, at its cap passes, and the budget limit caps every place', () => {
  page(
    'busy',
    `export const load = async () => {
  const a = await api.content.list('x');
  return { a, b: api.org.stats('x').catch(() => null), c: api.tiers.list('x').catch(() => null) };
};`
  );
  assert.deepEqual(problems({ '/busy': 3 }), []);
  const over = problems({ '/busy': 2 });
  assert.equal(over.length, 1);
  assert.match(
    over[0],
    /^calls: \/busy names 3 worker reads, over its cap of 2: content\.list, org\.stats, tiers\.list$/
  );
  const measured = loaderFiles(join(root, ORG)).map(measure);
  assert.match(
    problemsOf(measured, budgets({ '/busy': 3 }, 2), new Map())[0],
    /over its cap of 2/
  );
});

// --- listed, parse, places --------------------------------------------------

test('a load with no cap fails; a cap whose load is gone must be lowered to 0', () => {
  page('new-place', 'export const load = async () => ({ a: 1 });');
  assert.deepEqual(rule(problems({})), ['listed']);
  assert.match(problems({})[0], /\/new-place has no cap/);
  assert.match(
    problems({ '/new-place': 0, '/gone': 4 })[0],
    /\/gone has no server load now, so it asks nothing: lower its cap in budgets\.json to 0/
  );
  assert.deepEqual(problems({ '/new-place': 0, '/gone': 0 }), []);
});

test('a load that does not parse fails; a page with only actions asks nothing', () => {
  page('broken', 'export const load = async () => { return { a: ');
  page(
    'actions-only',
    'export const actions = { default: async () => api.checkout.create() };'
  );
  const found = problems({ '/broken': 0, '/actions-only': 0 });
  assert.deepEqual(found, ['parse: /broken does not parse']);
  const actions = measure(
    join(root, ORG, '(space)/actions-only/+page.server.ts')
  );
  assert.deepEqual(actions.reads, []);
});

test('names a place by its route below the org, groups dropped, the studio left out', () => {
  const frame = write(
    `${ORG}/+layout.server.ts`,
    'export const load = async () => ({});'
  );
  const home = page('', 'export const load = async () => ({});');
  const topic = page(
    'topics/[topicSlug]',
    'export const load = async () => ({});'
  );
  write(
    `${ORG}/studio/+page.server.ts`,
    'export const load = async () => ({});'
  );
  assert.equal(placeOf(frame), '/ (frame)');
  assert.equal(placeOf(home), '/');
  assert.equal(placeOf(topic), '/topics/[topicSlug]');
  assert.deepEqual(loaderFiles(join(root, ORG)).map(placeOf).sort(), [
    '/',
    '/ (frame)',
    '/topics/[topicSlug]',
  ]);
});

// --- CLI --------------------------------------------------------------------

/** The gate run through a symlink, as CI may (is-entrypoint.mjs). */
function cli(...args) {
  const link = join(
    mkdtempSync(join(tmpdir(), 'loader-rule-cli-')),
    'gate.mjs'
  );
  symlinkSync(GATE, link);
  return spawnSync(process.execPath, [link, ...args], { encoding: 'utf8' });
}

test('the CLI exits 1 on a held frame, 0 on a good tree (run through a symlink)', () => {
  write('src/lib/perf/budgets.json', JSON.stringify(budgets({ '/held': 2 })));
  page(
    'held',
    `export const load = async () => {
  const a = await api.content.list('x');
  const b = await api.org.stats('x');
  return { a, b };
};`
  );
  const bad = cli('--src', join(root, 'src'));
  assert.equal(bad.status, 1, bad.stderr);
  assert.match(
    bad.stderr,
    /frame-first: \/held waits on 2 reads and streams none/
  );

  rmSync(join(root, 'src/routes'), { recursive: true });
  page(
    'held',
    `export const load = async () => {
  const a = await api.content.list('x');
  return { a, b: api.org.stats('x').catch(() => null) };
};`
  );
  const good = cli(`--src=${join(root, 'src')}`);
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /The loader rule holds for 1 loads\./);
});

test('the CLI fails closed: a bad flag, a --src with no directory or no org routes, or no loads', () => {
  assert.equal(cli('--rot').status, 2);
  assert.match(cli('--src').stderr, /--src needs a directory/);
  assert.match(cli('--src', join(root, 'nope')).stderr, /no org routes under/);
  assert.match(
    argsOf(['--json', '--src', root]).error ?? '',
    /no org routes under/
  );
  mkdirSync(join(root, ORG), { recursive: true });
  const empty = cli('--src', join(root, 'src'));
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /read 0 loads/);
});
