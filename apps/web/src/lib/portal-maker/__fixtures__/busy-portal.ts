/**
 * A portal as visitors have it, and what somebody might do to it in the maker,
 * at random and the same on every run. For what has to hold whatever was done.
 */
import type { PortalDoc } from '@codex/shared-types';
import { DEFAULT_PORTAL_PAGE } from '@codex/validation/pure';
import { blankPortal } from '../blank';
import { changesOf } from '../changes';
import {
  freshStage,
  movePiece,
  moveStage,
  placePiece,
  takePieceOut,
  takeStageOut,
} from '../path';

export const page = (doc: PortalDoc) => doc.page ?? DEFAULT_PORTAL_PAGE;
export const stage = (id: string, ...pieces: string[]) => ({
  ...freshStage(id),
  id,
  // One of them can be tried by anybody.
  practices: pieces.map((content) => ({ content, tryIt: content === 'd' })),
});
const picture = (key: string) => ({ key, w: 4, h: 3 });
export function livePortal(): PortalDoc {
  return {
    ...blankPortal('Quiet water'),
    line: 'Ten nights',
    after: ['You sleep'],
    voices: [{ text: 'It held me', by: 'Ana' }],
    cover: { ...picture('cover'), drawn: 'red' },
    stages: [
      stage('s1', 'a', 'b', 'c'),
      stage('s2', 'd', 'e'),
      stage('s3'),
      stage('s4', 'f'),
    ],
    price: { once: 4900, monthly: 900, yearly: 9000, memberships: ['t1'] },
    payWords: {
      ways: { purchase: { name: 'Yours', line: '', points: ['All of it'] } },
      best: 'purchase',
      note: '',
    },
    // A weather is Through's own question.
    page: 'through',
    choices: { through: { world: 'mist' } },
  };
}
function dice(seed: number) {
  let at = seed * 2654435761;
  const next = () => {
    at = (at + 0x6d2b79f5) | 0;
    let t = Math.imul(at ^ (at >>> 15), 1 | at);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const below = (n: number) => Math.floor(next() * n);
  return {
    below,
    pick: <T>(from: readonly T[]) => from[below(from.length)] as T,
  };
}
/** Between one and nine things somebody does in the maker. */
function workOn(doc: PortalDoc, seed: number): void {
  const { below, pick } = dice(seed);
  const some = () => pick(doc.stages.length ? doc.stages : [stage('none')]);
  const spot = () => {
    const { id, practices } = some();
    return practices.length
      ? { stage: id, content: pick(practices).content }
      : null;
  };
  const money = () => pick([null, 900, 4900, 9000]);
  const acts: (() => void)[] = [
    () => {
      doc.title = pick(['Salt', 'Ash', 'Quiet water']);
    },
    () => {
      doc.line = pick(['', 'Ten nights', 'A line']);
    },
    () => {
      doc.after = pick([[], ['You sleep'], ['', 'You wake']]);
    },
    () => {
      doc.voices = pick([[], [{ text: 'Yes', by: '' }]]);
    },
    () => {
      doc.off = pick([[], ['faq'], ['guide', 'voices']]);
    },
    () => {
      doc.page = pick([null, 'touch', 'through']);
    },
    () => {
      doc.choices.through = pick([{}, { world: 'night' }]);
    },
    () => {
      doc.cover = pick([null, { ...picture('new'), drawn: null }]);
    },
    () => {
      doc.firstPicture = pick([null, picture('old')]);
    },
    () => {
      doc.price.once = money();
    },
    () => {
      doc.price.monthly = money();
    },
    () => {
      doc.price.yearly = money();
    },
    () => {
      doc.price.memberships = pick([[], ['t1'], ['t2', 't1']]);
    },
    () => {
      doc.payWords.best = pick([null, 'purchase', 'tier:t2']);
    },
    () => {
      doc.payWords.note = pick(['', 'Stay as long as you like']);
    },
    () => {
      doc.payWords.ways[pick(['purchase', 'tier:t2', 'subscription-monthly'])] =
        {
          name: pick(['', 'Mine']),
          line: '',
          points: pick([[], ['', 'One']]),
        };
    },
    () => void doc.stages.splice(below(5), 0, stage(`n${below(1e6)}`)),
    () => void takeStageOut(doc, some().id),
    () => void moveStage(doc, some().id, below(doc.stages.length + 1)),
    () => {
      some().name = pick(['', 'Arrive']);
    },
    () => {
      some().picture = pick([null, picture('stage')]);
    },
    () => {
      const from = spot();
      if (from) movePiece(doc, from, { stage: some().id, gap: below(4) });
    },
    () => {
      const from = spot();
      if (from) takePieceOut(doc, from);
    },
    () => void placePiece(doc, pick(['a', 'd', 'x', 'y']), some().id),
    () => {
      for (const practice of some().practices) practice.tryIt = !practice.tryIt;
    },
  ];
  for (let i = below(9) + 1; i > 0; i -= 1) pick(acts)();
}

/** 1,500 of them: what visitors have, the draft, and what is changed in it. */
export const busyPortals = () =>
  Array.from({ length: 1500 }, (_, i) => {
    const live = livePortal();
    const draft = structuredClone(live);
    workOn(draft, i + 1);
    return { seed: i + 1, live, draft, changes: changesOf(live, draft, page) };
  });
