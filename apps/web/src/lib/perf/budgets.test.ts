// @vitest-environment node
/**
 * The budgets file (Codex-4mxee.10.12): every budget has its reason and a
 * check that reads it, and a loosened number fails unless the owner
 * countersigned it.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  type BudgetsFile,
  budgetCountersigns,
  budgetHash,
  budgetOf,
  budgetProblems,
  loosenings,
  unsignedLoosenings,
} from './budgets';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = join(here, 'budgets.json');
const REPO = resolve(here, '../../../../..');
const REPO_PATH = 'apps/web/src/lib/perf/budgets.json';
const file = JSON.parse(readFileSync(FILE, 'utf8')) as BudgetsFile;

const fixture = (
  over: Partial<BudgetsFile['budgets'][string]> = {}
): BudgetsFile => ({
  about: 'a',
  measured: 'm',
  budgets: {
    'move.requests': {
      limit: 0,
      unit: 'requests',
      better: 'lower',
      blocks: true,
      today: '1 or 2',
      reason: 'a move drawn from the copy waits on nothing',
      readers: ['apps/web/e2e/org/moves.spec.ts'],
      ...over,
    },
  },
});

describe('budgets.json', () => {
  it('gives every budget a limit, a reason and a check that reads it', () => {
    expect(budgetProblems(file)).toEqual([]);
    expect(Object.keys(file.budgets).length).toBeGreaterThanOrEqual(10);
  });

  it('names readers in the repo that exist', () => {
    const inRepo = Object.values(file.budgets)
      .flatMap((b) => b.readers)
      .filter((r) => /^(apps|packages|workers|scripts)\//.test(r));
    expect(inRepo.length).toBeGreaterThan(0);
    for (const reader of inRepo)
      expect(existsSync(join(REPO, reader)), reader).toBe(true);
  });

  it('holds the move test numbers: counts block, timings report', () => {
    expect(budgetOf(file, 'move.requests')).toMatchObject({
      limit: 0,
      blocks: true,
    });
    expect(budgetOf(file, 'back.requests')).toMatchObject({
      limit: 0,
      blocks: true,
    });
    expect(budgetOf(file, 'move.drawnMs')).toMatchObject({
      limit: 100,
      blocks: false,
    });
    expect(budgetOf(file, 'back.drawnMs')).toMatchObject({
      limit: 100,
      blocks: false,
    });
  });

  it("caps the code weight at each place's own number, lowered after parts 10.15, 10.16 and 10.17, raised while 10.18 builds, read by the weight check", () => {
    const READER = 'apps/web/scripts/check-weight.mjs';
    const script = budgetOf(file, 'script.perPlaceKb');
    const style = budgetOf(file, 'style.perPlaceKb');
    // Today's caps were 736 (a piece), 653 (For you) and 562 (Watch); part
    // 10.15 lowered every one to the weight check's count after its cuts
    // (493, 444, 478), part 10.16 (the words in modules) again, and part
    // 10.17 (no zod on any place) again. Part 10.18 has 3 kB of script and
    // 1 kB of style more while it builds (owner, 2026-12-18); the caps drop
    // to the final sizes after it. At its end every cap is the place's size
    // (6ca591b16) + 1 kB, rounded up (owner, 2026-12-19), so renamed hashes,
    // which swing a place by about 50 B, never fail a build. The search
    // screen then left every place's first script (step 6, read in the
    // background), and every cap came down by the same rule (58dd36dd7).
    expect(script).toMatchObject({ limit: 391, target: 350, blocks: true });
    expect(script?.places).toMatchObject({
      '/': 391,
      '/watch': 339,
      '/new': 328,
      '/content/morning-somatic-flow': 382,
    });
    expect(style).toMatchObject({ limit: 58, blocks: true });
    expect(style?.places).toMatchObject({ '/': 58, '/watch': 46 });
    // The same eleven places, measured once, for both.
    expect(Object.keys(script?.places ?? {})).toHaveLength(11);
    expect(Object.keys(style?.places ?? {})).toEqual(
      Object.keys(script?.places ?? {})
    );
    expect(budgetOf(file, 'script.sharedKb')).toMatchObject({
      limit: 303,
      blocks: true,
    });
    for (const id of [
      'script.perPlaceKb',
      'style.perPlaceKb',
      'script.sharedKb',
    ])
      expect(budgetOf(file, id)?.readers, id).toContain(READER);
  });

  it('finds a budget with no reason or no reader', () => {
    expect(budgetProblems(fixture({ reason: '' }))).toEqual([
      'move.requests: it has no reason (6 words at least)',
    ]);
    expect(budgetProblems(fixture({ readers: [] }))).toEqual([
      'move.requests: no check reads it',
    ]);
  });
});

describe('a budget with a limit for each place', () => {
  const weight = (places: Record<string, unknown>, limit = 600) =>
    fixture({ limit, unit: 'kB', places: places as Record<string, number> });

  it('finds a place that is not a number, or looser than the limit', () => {
    expect(budgetProblems(weight({ '/watch': 'big' }))).toEqual([
      'move.requests: its limit for /watch is not a number',
    ]);
    expect(budgetProblems(weight({ '/watch': 601 }))).toEqual([
      'move.requests: its limit for /watch (601) is looser than the limit (600)',
    ]);
    expect(budgetProblems(weight({ '/watch': 562, '/': 600 }))).toEqual([]);
  });

  it('fails a raised or a removed place, unsigned, and lets one tighten or be added', () => {
    const before = weight({ '/watch': 562, '/': 600 });
    const raised = loosenings(before, weight({ '/watch': 563, '/': 600 }));
    expect(raised.map((l) => l.what)).toEqual([
      'move.requests: its limit for /watch went from 562 to 563 kB',
    ]);
    expect(unsignedLoosenings(raised, budgetCountersigns([]))).toHaveLength(1);
    expect(loosenings(before, weight({ '/': 600 })).map((l) => l.what)).toEqual(
      ['move.requests: its limit for /watch was removed']
    );
    expect(
      loosenings(before, weight({ '/watch': 500, '/': 600, '/new': 555 }))
    ).toEqual([]);
  });
});

describe('a loosened budget needs the owner', () => {
  const before = fixture();

  it('lets a budget tighten with no countersign', () => {
    expect(loosenings(before, fixture({ limit: 0 }))).toEqual([]);
    const timing = fixture({ limit: 100, unit: 'ms', blocks: false });
    expect(
      loosenings(timing, fixture({ limit: 80, unit: 'ms', blocks: false }))
    ).toEqual([]);
  });

  it('fails a raised limit, a removed budget and a block turned off, unsigned', () => {
    const raised = fixture({ limit: 1 });
    const found = loosenings(before, raised);
    expect(found).toHaveLength(1);
    expect(found[0]?.what).toBe(
      'move.requests: its limit went from 0 to 1 requests'
    );
    expect(unsignedLoosenings(found, budgetCountersigns([]))).toHaveLength(1);

    const removed: BudgetsFile = { ...before, budgets: {} };
    expect(loosenings(before, removed)[0]?.sign).toBe(
      'G0-RAISE: BUDGET move.requests@removed — <why>'
    );
    expect(loosenings(before, fixture({ blocks: false }))[0]?.what).toBe(
      'move.requests: it no longer blocks'
    );
  });

  it('passes a raise the owner countersigned, at its content', () => {
    const raised = fixture({ limit: 1 });
    const found = loosenings(before, raised);
    const hash = budgetHash(raised.budgets['move.requests'] as never);
    const owner = `Accept one request\n\nG0-RAISE: BUDGET move.requests@${hash} — a slow read we accept for now`;
    expect(unsignedLoosenings(found, budgetCountersigns([owner]))).toEqual([]);
    // The same line for a different number covers nothing.
    const again = loosenings(before, fixture({ limit: 2 }));
    expect(unsignedLoosenings(again, budgetCountersigns([owner]))).toHaveLength(
      1
    );
  });

  it('never counts an agent trailer, an empty reason or the template', () => {
    const raised = fixture({ limit: 1 });
    const found = loosenings(before, raised);
    const hash = budgetHash(raised.budgets['move.requests'] as never);
    const line = `G0-RAISE: BUDGET move.requests@${hash}`;
    const agent = `${line} — a slow read we accept\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`;
    for (const message of [agent, `${line} — ok`, `${line} — <why>`]) {
      expect(
        unsignedLoosenings(found, budgetCountersigns([message]))
      ).toHaveLength(1);
    }
  });

  it('holds on this branch: nothing loosened since the base is unsigned', (ctx) => {
    // The base: the merge base with origin/dev, as the architecture gate
    // finds it for a branch (`ciBase` in scripts/checks/architecture-raises.mjs).
    // CI's test job checks out with fetch-depth: 0 (testing.yml) so the base
    // is there. Without it this FAILS in CI: a guard that skips in CI guards
    // nothing. Only a local clone with no origin/dev skips, and says so.
    const git = (...args: string[]) =>
      execFileSync('git', args, {
        cwd: REPO,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    const has = (object: string) => {
      try {
        git('cat-file', '-e', object);
        return true;
      } catch {
        return false;
      }
    };
    // A shallow clone can still hold the base (a fetch cut far back), so the
    // question is only whether the merge base is found.
    let base = '';
    try {
      base = git('merge-base', 'HEAD', 'origin/dev').trim();
    } catch {
      base = '';
    }
    if (!base || !has(`${base}^{commit}`)) {
      const why =
        'no base to judge budgets.json against: HEAD has no merge base with origin/dev in this clone';
      if (process.env.CI) {
        throw new Error(
          `${why}. CI must check this job out with fetch-depth: 0 (.github/workflows/testing.yml).`
        );
      }
      ctx.skip(`${why} (git fetch origin dev)`);
      return;
    }
    // Not there yet at the base: nothing to loosen.
    const atBase = has(`${base}:${REPO_PATH}`)
      ? (JSON.parse(git('show', `${base}:${REPO_PATH}`)) as BudgetsFile)
      : null;
    const messages = git('log', '-z', '--format=%B', `${base}..HEAD`).split(
      '\0'
    );
    const open = unsignedLoosenings(
      loosenings(atBase, file),
      budgetCountersigns(messages)
    );
    expect(open.map((l) => `${l.what}. The owner signs: ${l.sign}`)).toEqual(
      []
    );
  });
});
