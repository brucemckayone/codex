/**
 * Putting one change back. What it does is held to four things on made-up
 * portals, changed at random as somebody would: the change is gone, no other
 * is made by it, no practice is lost or doubled, and putting back all of them
 * leaves what visitors have.
 */
import type { PortalDoc } from '@codex/shared-types';
import { describe, expect, it } from 'vitest';
import {
  busyPortals,
  livePortal,
  page,
  stage,
} from '../__fixtures__/busy-portal';
import { changesOf } from '../changes';
import {
  movePiece,
  moveStage,
  placePiece,
  takePieceOut,
  takeStageOut,
} from '../path';
import { putBack } from '../put-back';

const pathOf = (doc: PortalDoc) =>
  doc.stages.map(({ id, practices }) =>
    `${id}: ${practices.map(({ content }) => content).join(' ')}`.trim()
  );
/** Change a copy, put one change back, and show the path. */
function putting(change: (doc: PortalDoc) => void, what: string) {
  const live = livePortal();
  const draft = structuredClone(live);
  change(draft);
  const one = changesOf(live, draft, page).find((c) => c.what === what);
  if (!one) throw new Error(`${what} is no change here`);
  putBack(draft, live, one, page);
  return { draft, left: changesOf(live, draft, page).map((c) => c.what) };
}

describe('a practice that was carried to another stage', () => {
  const carry = (doc: PortalDoc) =>
    void movePiece(doc, { stage: 's1', content: 'b' }, { stage: 's2', gap: 0 });

  it.each([
    'stage:s1:practices',
    'stage:s2:practices',
  ])('comes home with %s, and both are put back', (what) => {
    const { draft, left } = putting(carry, what);
    expect(pathOf(draft)).toEqual(['s1: a b c', 's2: d e', 's3:', 's4: f']);
    expect(left).toEqual([]);
  });

  it('comes home when the new stage it was put into goes', () => {
    const { draft, left } = putting((doc) => {
      doc.stages.push(stage('n1'));
      movePiece(doc, { stage: 's1', content: 'b' }, { stage: 'n1', gap: 0 });
      placePiece(doc, 'new', 'n1');
    }, 'stage:n1:new');
    expect(pathOf(draft)).toEqual(['s1: a b c', 's2: d e', 's3:', 's4: f']);
    expect(left).toEqual([]);
  });

  it('leaves where it went when the stage it was in comes back', () => {
    const { draft, left } = putting((doc) => {
      movePiece(doc, { stage: 's2', content: 'e' }, { stage: 's4', gap: 1 });
      takeStageOut(doc, 's2');
    }, 'stage:s2:gone');
    expect(pathOf(draft)).toEqual(['s1: a b c', 's2: d e', 's3:', 's4: f']);
    expect(left).toEqual([]);
  });

  it('stays out when the stage it came from is gone too, and that is still said', () => {
    const { draft, left } = putting((doc) => {
      movePiece(doc, { stage: 's2', content: 'e' }, { stage: 's4', gap: 1 });
      takeStageOut(doc, 's2');
    }, 'stage:s4:practices');
    expect(pathOf(draft)).toEqual(['s1: a b c', 's3:', 's4: f']);
    expect(left).toEqual(['stage:s2:gone']);
  });
});

it('a practice that an old page has in two stages stays in both', () => {
  const live = livePortal();
  live.stages[1]?.practices.push({ content: 'a', tryIt: false });
  const draft = structuredClone(live);
  takePieceOut(draft, { stage: 's1', content: 'a' });
  const [change] = changesOf(live, draft, page);
  if (change) putBack(draft, live, change, page);
  expect(pathOf(draft)).toEqual(['s1: a b c', 's2: d e a', 's3:', 's4: f']);
});

it('an answer nobody had given is none again, not an empty one', () => {
  const { draft } = putting((doc) => {
    doc.choices.through = { world: 'mist', slow: true };
  }, 'choice:slow');
  expect(Object.keys(draft.choices.through ?? {})).toEqual(['world']);
});

describe('a stage', () => {
  it('that was taken out comes back between the ones it stood between', () => {
    const { draft } = putting((doc) => {
      takeStageOut(doc, 's3');
      doc.stages.splice(1, 0, stage('n1'));
    }, 'stage:s3:gone');
    expect(draft.stages.map(({ id }) => id)).toEqual([
      's1',
      'n1',
      's2',
      's3',
      's4',
    ]);
  });

  it('in its old order leaves a new one where it was put', () => {
    const { draft, left } = putting((doc) => {
      doc.stages.splice(2, 0, stage('n1'));
      moveStage(doc, 's4', 0);
    }, 'stages');
    expect(draft.stages.map(({ id }) => id)).toEqual([
      's1',
      's2',
      's3',
      'n1',
      's4',
    ]);
    expect(left).toEqual(['stage:n1:new']);
  });
});

describe('the words beside the prices', () => {
  it('go back for what is sold already, and stay for a way that is new', () => {
    const { draft, left } = putting((doc) => {
      doc.price.memberships.push('t2');
      doc.payWords.ways['tier:t2'] = { name: 'New', line: '', points: [] };
      doc.payWords.ways.purchase = { name: 'Mine', line: '', points: [] };
      doc.payWords.best = 'subscription-annual';
    }, 'payWords');
    expect(draft.payWords).toEqual({
      ways: {
        purchase: { name: 'Yours', line: '', points: ['All of it'] },
        'tier:t2': { name: 'New', line: '', points: [] },
      },
      best: 'purchase',
      note: '',
    });
    expect(left).toEqual(['memberships']);
  });
});

// ── At random ────────────────────────────────────────────────────────────────

/** What one change can hide of another, until it is put back. */
const HIDES: [RegExp, RegExp][] = [
  [/^page$/, /^choice:/],
  [/^(once|monthly|memberships)$/, /^payWords$/],
];

describe('whatever was done', () => {
  const cases = busyPortals();
  const whats = (live: PortalDoc, draft: PortalDoc) =>
    changesOf(live, draft, page).map(({ what }) => what);

  it('one that is put back is gone, and none is made by it', () => {
    let tried = 0;
    for (const { seed, live, draft, changes } of cases)
      for (const change of changes) {
        const now = structuredClone(draft);
        putBack(now, live, change, page);
        const before = changes.map(({ what }) => what);
        const made = whats(live, now).filter(
          (what) =>
            !before.includes(what) &&
            // The order inside a stage is said once its practices are the same.
            !before.includes(what.replace(/:(order|tryIt)$/, ':practices')) &&
            !HIDES.some(
              ([hid, shown]) => hid.test(change.what) && shown.test(what)
            )
        );
        expect([seed, change.what, whats(live, now)]).not.toEqual([
          seed,
          change.what,
          expect.arrayContaining([change.what]),
        ]);
        expect([seed, change.what, made]).toEqual([seed, change.what, []]);
        tried += 1;
      }
    expect(tried).toBeGreaterThan(3000);
    // Carried from one stage to another, not only taken out or put in.
    const carried = cases.filter(({ live, draft }) =>
      live.stages.some(({ id, practices }) =>
        practices.some(({ content }) =>
          draft.stages.some(
            (now) =>
              now.id !== id && now.practices.some((p) => p.content === content)
          )
        )
      )
    );
    expect(carried.length).toBeGreaterThan(200);
  });

  it('no practice is in the path twice, and none that visitors have falls out of it', () => {
    for (const { seed, live, draft, changes } of cases)
      for (const change of changes) {
        const all = (doc: PortalDoc) =>
          doc.stages.flatMap(({ practices }) =>
            practices.map(({ content }) => content)
          );
        const now = structuredClone(draft);
        putBack(now, live, change, page);
        const held = all(now);
        expect([seed, change.what, held]).toEqual([
          seed,
          change.what,
          [...new Set(held)],
        ]);
        // What was in the draft and is live is still there, unless the stage it
        // is live in was taken out.
        const homeless = new Set(
          live.stages
            .filter(({ id }) => !now.stages.some((s) => s.id === id))
            .flatMap(({ practices }) => practices.map((p) => p.content))
        );
        const lost = all(draft).filter(
          (content) =>
            all(live).includes(content) &&
            !homeless.has(content) &&
            !held.includes(content)
        );
        expect([seed, change.what, lost]).toEqual([seed, change.what, []]);
      }
  });

  it('all of them put back, first or last first, leave what visitors have', () => {
    for (const { seed, live, draft } of cases)
      for (const end of ['shift', 'pop'] as const) {
        const now = structuredClone(draft);
        let steps = 0;
        for (;;) {
          const change = changesOf(live, now, page)[end]();
          if (!change || steps > 60) break;
          putBack(now, live, change, page);
          steps += 1;
        }
        expect([seed, end, whats(live, now)]).toEqual([seed, end, []]);
        expect([seed, pathOf(now)]).toEqual([seed, pathOf(live)]);
      }
  });
});
