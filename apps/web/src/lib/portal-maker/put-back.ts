/**
 * "Put it back": one change undone in the draft, as visitors have it now
 * (`changes.ts` finds them, and names them).
 *
 * WHAT IS PUT BACK IS WHAT IS SAID, and what the same act did elsewhere. A
 * practice that was carried from one stage to another is a change in both, and
 * putting back either brings it home: it never falls out of the path between
 * the two. Nothing else is touched, and nothing new is changed by it. What one
 * change was hiding can come to light, such as another page's answers when the
 * page itself is put back.
 */
import type { PortalDoc, PortalDocStage } from '@codex/shared-types';
import { type PortalChange, sharedWays } from './changes';
import { MOST } from './limits';
import { stageAt, stageWith } from './path';

type Practice = PortalDocStage['practices'][number];

/** Where something goes that stood among `before`: after what it came after. */
function placeAfter<T>(
  one: T,
  before: readonly T[],
  now: readonly T[]
): number {
  for (let i = before.indexOf(one) - 1; i >= 0; i -= 1) {
    const at = now.indexOf(before[i] as T);
    if (at >= 0) return at + 1;
  }
  return 0;
}

/** What both have, in the order it had before; what is new keeps its place. */
function inOldOrder<T>(
  now: readonly T[],
  before: readonly string[],
  idOf: (one: T) => string
): T[] {
  const known = now.filter((one) => before.includes(idOf(one)));
  known.sort((a, b) => before.indexOf(idOf(a)) - before.indexOf(idOf(b)));
  return now.map((one) =>
    before.includes(idOf(one)) ? (known.shift() as T) : one
  );
}

const contents = (practices: readonly Practice[]) =>
  practices.map(({ content }) => content);

function putPathBack(
  draft: PortalDoc,
  live: PortalDoc,
  id: string,
  what: string
): void {
  const old = live.stages[stageAt(live, id)];
  const stage = draft.stages[stageAt(draft, id)];
  const heldThere = (at: string, content: string) =>
    !!live.stages[stageAt(live, at)]?.practices.some(
      (p) => p.content === content
    );

  /** What this stage had is here again, so it isn't where it was carried to. */
  const takeFromOthers = () => {
    for (const other of draft.stages)
      if (other.id !== id)
        other.practices = other.practices.filter(
          ({ content }) =>
            !heldThere(id, content) || heldThere(other.id, content)
        );
  };
  /** What was carried here goes to the stage it came from, if that is there. */
  const sendHome = (gone: readonly Practice[]) => {
    for (const { content } of gone) {
      if (stageWith(draft, content)) continue;
      const from = stageWith(live, content);
      const home = from && draft.stages[stageAt(draft, from.id)];
      const was = from?.practices.find((p) => p.content === content);
      if (!home || !was) continue;
      const at = placeAfter(
        content,
        contents(from.practices),
        contents(home.practices)
      );
      home.practices.splice(at, 0, { ...was });
    }
  };

  if (what === 'new' && stage) {
    draft.stages.splice(draft.stages.indexOf(stage), 1);
    sendHome(stage.practices);
    return;
  }
  if (!old) return;
  if (what === 'gone') {
    if (stage || draft.stages.length >= MOST.stages) return;
    const ids = (doc: PortalDoc) => doc.stages.map((one) => one.id);
    draft.stages.splice(
      placeAfter(id, ids(live), ids(draft)),
      0,
      structuredClone(old)
    );
    takeFromOthers();
    return;
  }
  if (!stage) return;
  if (what === 'practices') {
    const carried = stage.practices.filter(
      ({ content }) => !heldThere(id, content)
    );
    stage.practices = structuredClone(old.practices);
    takeFromOthers();
    sendHome(carried);
  } else if (what === 'order')
    stage.practices = inOldOrder(
      stage.practices,
      contents(old.practices),
      ({ content }) => content
    );
  else if (what === 'tryIt') {
    for (const practice of stage.practices) {
      const was = old.practices.find((p) => p.content === practice.content);
      if (was) practice.tryIt = was.tryIt;
    }
  } else if (what === 'name' || what === 'gloss' || what === 'about')
    stage[what] = old[what];
  else if (what === 'picture') stage.picture = structuredClone(old.picture);
}

function putPayWordsBack(draft: PortalDoc, live: PortalDoc): void {
  const ways = sharedWays(live, draft);
  const [was, now] = [live.payWords, draft.payWords];
  now.note = was.note;
  // One that marks a way only the draft sells isn't seen yet, and is kept.
  if (!was.best || ways.includes(was.best) || ways.includes(now.best ?? ''))
    now.best = ways.includes(was.best ?? '') ? was.best : null;
  for (const id of ways) {
    const words = was.ways[id];
    if (words) now.ways[id] = structuredClone(words);
    else delete now.ways[id];
  }
}

/** Undo one change in the draft. `page`: the page that draws a document. */
export function putBack(
  draft: PortalDoc,
  live: PortalDoc,
  { what }: PortalChange,
  page: (doc: PortalDoc) => string
): void {
  const copy = <K extends keyof PortalDoc>(name: K) => {
    draft[name] = structuredClone(live[name]);
  };
  const [kind, key = '', field = ''] = what.split(':');
  if (kind === 'stage') {
    putPathBack(draft, live, key, field);
    return;
  }
  if (kind === 'choice') {
    const uses = page(draft);
    const was = live.choices[uses]?.[key];
    const answers = { ...draft.choices[uses] };
    if (was === undefined) delete answers[key];
    else answers[key] = structuredClone(was);
    draft.choices = { ...draft.choices, [uses]: answers };
    return;
  }
  switch (what) {
    case 'stages':
      draft.stages = inOldOrder(
        draft.stages,
        live.stages.map(({ id }) => id),
        ({ id }) => id
      );
      return;
    case 'cover':
      copy('cover');
      copy('firstPicture');
      return;
    case 'once':
      draft.price.once = live.price.once;
      return;
    case 'monthly':
      draft.price.monthly = live.price.monthly;
      draft.price.yearly = live.price.yearly;
      return;
    case 'memberships':
      draft.price.memberships = [...live.price.memberships];
      return;
    case 'payWords':
      putPayWordsBack(draft, live);
      return;
    default:
      if (what in live) copy(what as keyof PortalDoc);
  }
}
