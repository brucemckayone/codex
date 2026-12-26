/**
 * What was changed since a portal was last published. The bar and the list
 * count these, and Publish says them, so they are found in one place.
 *
 * A change is something a person inside, or somebody buying, could notice. Words
 * kept for another page are none, nor is what the maker remembers for itself.
 */
import type { PortalDoc } from '@codex/shared-types';
import type { MakerStep } from './row-words';

export interface PortalChange {
  /** The step it was made on. */
  step: MakerStep;
  /** The field, or `stage:<id>:<what>`. */
  what: string;
}

/** The same, whatever order the database gives an object's names back in. */
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  const names = Object.keys(x);
  return (
    names.length === Object.keys(y).length &&
    names.every((name) => name in y && same(x[name], y[name]))
  );
}

const sorted = (list: readonly string[]) => [...list].sort();

function stageChanges(live: PortalDoc, draft: PortalDoc): PortalChange[] {
  const out: PortalChange[] = [];
  const add = (id: string, what: string) =>
    out.push({ step: 'path', what: `stage:${id}:${what}` });
  const was = new Map(live.stages.map((stage) => [stage.id, stage]));
  const now = new Set(draft.stages.map(({ id }) => id));
  for (const stage of draft.stages) {
    const old = was.get(stage.id);
    if (!old) {
      add(stage.id, 'new');
      continue;
    }
    for (const field of ['name', 'gloss', 'about', 'picture'] as const)
      if (!same(old[field], stage[field])) add(stage.id, field);
    const [before, after] = [old, stage].map(({ practices }) =>
      practices.map(({ content }) => content)
    ) as [string[], string[]];
    if (!same(sorted(before), sorted(after))) add(stage.id, 'practices');
    else if (!same(before, after)) add(stage.id, 'order');
    const tries = ({ practices }: typeof stage) =>
      sorted(practices.flatMap((p) => (p.tryIt ? [p.content] : [])));
    // One that was taken out took its "try it" with it: that is said already.
    const both = (list: string[], other: string[]) =>
      list.filter((content) => other.includes(content));
    if (!same(both(tries(old), after), both(tries(stage), before)))
      add(stage.id, 'tryIt');
  }
  for (const { id } of live.stages) if (!now.has(id)) add(id, 'gone');
  const kept = (stages: PortalDoc['stages']) =>
    stages.map(({ id }) => id).filter((id) => was.has(id) && now.has(id));
  if (!same(kept(live.stages), kept(draft.stages)))
    out.push({ step: 'path', what: 'stages' });
  return out;
}

/** None for a portal that was never live: all of it is new. */
export function changesOf(
  live: PortalDoc | null,
  draft: PortalDoc,
  /** The page that draws it, whether it was chosen or is the space's first. */
  page: (doc: PortalDoc) => string
): PortalChange[] {
  if (!live) return [];
  const out: PortalChange[] = [];
  const field = (step: MakerStep, name: keyof PortalDoc) => {
    if (!same(live[name], draft[name])) out.push({ step, what: name });
  };
  for (const name of ['title', 'line', 'cover', 'film', 'searchWords'] as const)
    field('about', name);
  const uses = page(draft);
  if (page(live) !== uses) out.push({ step: 'about', what: 'page' });
  else {
    const [before = {}, after = {}] = [live.choices[uses], draft.choices[uses]];
    for (const name of new Set([...Object.keys(before), ...Object.keys(after)]))
      if (!same(before[name] ?? null, after[name] ?? null))
        out.push({ step: 'page', what: `choice:${name}` });
  }
  out.push(...stageChanges(live, draft));
  for (const name of [
    'forYou',
    'after',
    'needs',
    'guide',
    'voices',
    'faq',
  ] as const)
    field('page', name);
  if (!same(sorted(live.off), sorted(draft.off)))
    out.push({ step: 'page', what: 'off' });
  if (live.price.once !== draft.price.once)
    out.push({ step: 'price', what: 'once' });
  if (
    live.price.monthly !== draft.price.monthly ||
    live.price.yearly !== draft.price.yearly
  )
    out.push({ step: 'price', what: 'monthly' });
  if (!same(sorted(live.price.memberships), sorted(draft.price.memberships)))
    out.push({ step: 'price', what: 'memberships' });
  return out;
}
