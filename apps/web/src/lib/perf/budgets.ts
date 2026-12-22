/**
 * The speed budgets (Org Home part 10.12, Codex-4mxee.10.12): reading
 * `budgets.json`, and the rule that its numbers only get tighter.
 *
 * WHAT. `budgets.json` is the one list of every speed number in the
 * performance plan ("The bar, as numbers"), each with its reason and the
 * check that reads it. It fails nothing itself: the move test
 * (`e2e/org/moves.spec.ts`) and the checks to come read their numbers here.
 *
 * THE RULE. A budget may be lowered freely. Loosening one, which is raising
 * its limit or one place's, removing it or one of its places, or turning a
 * blocking budget into a reported one, needs the OWNER's countersign, the
 * way the architecture gate's exceptions work
 * (`scripts/checks/architecture-raises.mjs`): a trailer
 *
 *   G0-RAISE: BUDGET <id>@<hash> — <reason of three words or more>
 *
 * in a commit since the base that carries no `Co-Authored-By: Claude` line,
 * so an agent can never sign its own raise. The `<hash>` names the budget as
 * the change leaves it, so a countersign covers exactly what the owner saw.
 *
 * Pure: no file or git access here, so the move test, the unit test and any
 * later check share one reading of the file.
 */

/** One budget, as `budgets.json` holds it. */
export interface Budget {
  limit: number;
  /** A later goal the limit is lowered towards, when there is one. */
  target?: number;
  unit: string;
  /** Which way is tighter. */
  better: 'lower' | 'higher';
  /** Counts block a change; timings only report (owner, 2026-12-16). */
  blocks: boolean;
  /** What it measured before the budget, and where. */
  today: string;
  reason: string;
  /** What it applies to. */
  scope?: string;
  /**
   * A limit for each place, where places differ (the code weight): each is
   * read the budget's way, and `limit` is the loosest of them. Raising one,
   * or removing one, is a loosening like raising `limit`.
   */
  places?: Record<string, number>;
  /** The checks that read it: a repo path, or where the reader lives. */
  readers: string[];
}

export interface BudgetsFile {
  about: string;
  measured: string;
  budgets: Record<string, Budget>;
}

/** A budget looser than it was at the base. */
export interface Loosening {
  id: string;
  /** Words for the change, for the message that asks for the countersign. */
  what: string;
  /** The countersign that covers it (the `<reason>` is the owner's). */
  sign: string;
}

const MIN_REASON_WORDS = 6;

/** Everything wrong with the file's shape: empty when every budget is whole. */
export function budgetProblems(file: unknown): string[] {
  if (!file || typeof file !== 'object' || !('budgets' in file)) {
    return ['the file has no "budgets" object'];
  }
  const { budgets } = file as { budgets: unknown };
  if (!budgets || typeof budgets !== 'object') {
    return ['"budgets" is not an object'];
  }
  const problems: string[] = [];
  for (const [id, raw] of Object.entries(budgets)) {
    const b = raw as Partial<Budget> | null;
    if (!b || typeof b !== 'object') {
      problems.push(`${id}: not an object`);
      continue;
    }
    if (typeof b.limit !== 'number' || !Number.isFinite(b.limit)) {
      problems.push(`${id}: its limit is not a number`);
    }
    if (b.target !== undefined && typeof b.target !== 'number') {
      problems.push(`${id}: its target is not a number`);
    }
    for (const [place, value] of Object.entries(b.places ?? {})) {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        problems.push(`${id}: its limit for ${place} is not a number`);
      } else if (
        typeof b.limit === 'number' &&
        (b.better === 'lower' || b.better === 'higher') &&
        looser(b.better, b.limit, value)
      ) {
        problems.push(
          `${id}: its limit for ${place} (${value}) is looser than the limit (${b.limit})`
        );
      }
    }
    if (b.better !== 'lower' && b.better !== 'higher') {
      problems.push(`${id}: "better" must be "lower" or "higher"`);
    }
    if (typeof b.blocks !== 'boolean') {
      problems.push(`${id}: "blocks" must say whether it blocks`);
    }
    if (typeof b.unit !== 'string' || !b.unit.trim()) {
      problems.push(`${id}: it has no unit`);
    }
    if (typeof b.today !== 'string' || !b.today.trim()) {
      problems.push(`${id}: it does not say what today measured`);
    }
    if (
      typeof b.reason !== 'string' ||
      b.reason.trim().split(/\s+/).length < MIN_REASON_WORDS
    ) {
      problems.push(
        `${id}: it has no reason (${MIN_REASON_WORDS} words at least)`
      );
    }
    if (
      !Array.isArray(b.readers) ||
      b.readers.length === 0 ||
      b.readers.some((r) => typeof r !== 'string' || !r.trim())
    ) {
      problems.push(`${id}: no check reads it`);
    }
  }
  return problems;
}

/** One budget's countersign hash: 8 hex digits of FNV-1a over its JSON. */
export function budgetHash(budget: Budget): string {
  const text = JSON.stringify(budget, Object.keys(budget).sort());
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Whether `next` is a looser number than `prev`, read the budget's way. */
const looser = (better: Budget['better'], prev: number, next: number) =>
  better === 'lower' ? next > prev : next < prev;

/**
 * Every budget the change loosens, from the base's file to this one. A
 * removed budget is signed by its id alone (`@removed`).
 */
export function loosenings(
  before: BudgetsFile | null,
  after: BudgetsFile
): Loosening[] {
  if (!before) return [];
  const out: Loosening[] = [];
  const sign = (id: string, state: string) =>
    `G0-RAISE: BUDGET ${id}@${state} — <why>`;
  for (const [id, prev] of Object.entries(before.budgets)) {
    const next = after.budgets[id];
    if (!next) {
      out.push({ id, what: `${id} was removed`, sign: sign(id, 'removed') });
      continue;
    }
    const why: string[] = [];
    if (next.better !== prev.better) {
      why.push(`its better way turned from ${prev.better} to ${next.better}`);
    } else if (looser(next.better, prev.limit, next.limit)) {
      why.push(
        `its limit went from ${prev.limit} to ${next.limit} ${next.unit}`
      );
    }
    if (next.better === prev.better) {
      for (const [place, was] of Object.entries(prev.places ?? {})) {
        const now = next.places?.[place];
        if (now === undefined) {
          why.push(`its limit for ${place} was removed`);
        } else if (looser(next.better, was, now)) {
          why.push(
            `its limit for ${place} went from ${was} to ${now} ${next.unit}`
          );
        }
      }
    }
    if (prev.blocks && !next.blocks) why.push('it no longer blocks');
    if (why.length > 0) {
      out.push({
        id,
        what: `${id}: ${why.join(', and ')}`,
        sign: sign(id, budgetHash(next)),
      });
    }
  }
  return out;
}

/** The trailer the architecture gate reads; the reason is three words or more. */
const COUNTERSIGN =
  /^[ \t]*G0-RAISE:[ \t]+BUDGET[ \t]+(\S+@[0-9a-z]+)[ \t]+(?:—|--?)[ \t]+(.+?)[ \t]*$/gm;
/** A commit an agent wrote: its countersigns never count. */
const AGENT_COMMIT =
  /^Co-Authored-By:.*(?:\bClaude\b|noreply@anthropic\.com)/im;

/** The budget countersigns in some commit messages, as `<id>@<hash>`. */
export function budgetCountersigns(messages: readonly string[]): Set<string> {
  const signed = new Set<string>();
  for (const message of messages) {
    if (AGENT_COMMIT.test(message)) continue;
    for (const m of message.matchAll(COUNTERSIGN)) {
      const [, target, reason] = m;
      if (!target || !reason) continue;
      if (/<[^>]*>/.test(reason) || reason.split(/\s+/).length < 3) continue;
      signed.add(target);
    }
  }
  return signed;
}

/** The loosenings no owner's countersign covers. */
export function unsignedLoosenings(
  found: readonly Loosening[],
  signed: ReadonlySet<string>
): Loosening[] {
  return found.filter((l) => {
    const target = l.sign.match(/BUDGET (\S+@\S+)/)?.[1];
    return !target || !signed.has(target);
  });
}

/** One budget by id, or undefined: a reader asserts it is there, so a misspelt id fails its check. */
export function budgetOf(file: BudgetsFile, id: string): Budget | undefined {
  return file.budgets[id];
}
