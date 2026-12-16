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

  it('finds a budget with no reason or no reader', () => {
    expect(budgetProblems(fixture({ reason: '' }))).toEqual([
      'move.requests: it has no reason (6 words at least)',
    ]);
    expect(budgetProblems(fixture({ readers: [] }))).toEqual([
      'move.requests: no check reads it',
    ]);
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

  it('holds on this branch: nothing loosened since the base is unsigned', () => {
    // The base: the merge base with origin/dev, when this clone has it. A
    // shallow CI clone has no history, and the fixtures above prove the rule.
    const git = (...args: string[]) =>
      execFileSync('git', args, {
        cwd: REPO,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    let base: string;
    try {
      base = git('merge-base', 'HEAD', 'origin/dev').trim();
    } catch {
      return;
    }
    let atBase: BudgetsFile | null = null;
    try {
      atBase = JSON.parse(git('show', `${base}:${REPO_PATH}`)) as BudgetsFile;
    } catch {
      atBase = null; // not there yet at the base: nothing to loosen
    }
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
