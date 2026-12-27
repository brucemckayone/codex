/**
 * What was changed since a portal was last published. The bar and the list
 * count these, and Publish says them, so they are found in one place.
 *
 * A change is something a person inside, or somebody buying, could notice. Words
 * kept for another page are none, nor is what the maker remembers for itself.
 */
import type { PortalDoc } from '@codex/shared-types';
import { answerOf, cardFor } from './page-cards';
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

/** Without the rows that were only begun: no visitor sees one of those. */
const begun = (row: unknown): boolean =>
  typeof row === 'string'
    ? !row.trim()
    : !!row &&
      typeof row === 'object' &&
      Object.values(row).every((v) => typeof v === 'string' && !v.trim());
const written = (value: unknown): unknown =>
  Array.isArray(value) ? value.filter((row) => !begun(row)) : (value ?? null);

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

/** The ways that both sell, by the checkout's ids. */
export function sharedWays(a: PortalDoc, b: PortalDoc): string[] {
  const sold = ({ price }: PortalDoc) => [
    ...(price.once === null ? [] : ['purchase']),
    ...(price.monthly === null ? [] : ['subscription-monthly']),
    ...(price.yearly === null ? [] : ['subscription-annual']),
    ...price.memberships.map((id) => `tier:${id}`),
  ];
  const there = new Set(sold(b));
  return sold(a).filter((id) => there.has(id));
}

/** What is said of the ways to pay. Words for one that isn't sold show nobody. */
function payWordsDiffer(live: PortalDoc, draft: PortalDoc): boolean {
  const ways = sharedWays(live, draft);
  const said = ({ payWords }: PortalDoc) => ({
    best: ways.find((id) => id === payWords.best) ?? null,
    note: payWords.note.trim(),
    ways: ways.map((id) => {
      const { name = '', line = '', points = [] } = payWords.ways[id] ?? {};
      return [name.trim(), line.trim(), written(points)];
    }),
  });
  return !same(said(live), said(draft));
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
    if (!same(written(live[name]), written(draft[name])))
      out.push({ step, what: name });
  };
  for (const name of ['title', 'line', 'film', 'searchWords'] as const)
    field('about', name);
  // An old page's first picture is one question with the cover: which of them.
  if (
    !same(live.cover, draft.cover) ||
    !same(live.firstPicture, draft.firstPicture)
  )
    out.push({ step: 'about', what: 'cover' });
  const uses = page(draft);
  if (page(live) !== uses) out.push({ step: 'about', what: 'page' });
  else {
    // As the page takes them: a switch that was turned off and on again says
    // what it said before anybody touched it.
    const card = cardFor(uses);
    const answered = (doc: PortalDoc, key: string) => {
      const question = card?.questions.find((one) => one.key === key);
      const value = question
        ? answerOf(doc, card, question)
        : doc.choices[uses]?.[key];
      const said = written(value);
      return said === '' || (Array.isArray(said) && !said.length) ? null : said;
    };
    const names = [live, draft].flatMap((d) =>
      Object.keys(d.choices[uses] ?? {})
    );
    for (const name of new Set(names))
      if (!same(answered(live, name), answered(draft, name)))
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
  if (payWordsDiffer(live, draft))
    out.push({ step: 'price', what: 'payWords' });
  return out;
}
