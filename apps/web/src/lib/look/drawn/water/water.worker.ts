/** Works out one part of Explore's drawing, away from the page (`./jobs`). */
import type { Asked } from '../land/crew';
import { fieldOf } from '../land/field-of';
import { halvesOf } from '../land/halves';
import type { Jobs } from './jobs';
import { quiet } from './quiet';
import { banks } from './streams';

const JOBS: Jobs = {
  field: fieldOf,
  quiet,
  banks: (plan) => {
    const answer = banks(plan);
    return { ...answer, out: halvesOf(answer.out) };
  },
};

addEventListener('message', ({ data }: MessageEvent<Asked<Jobs>>) => {
  const work = JOBS[data.what] as (plan: Asked<Jobs>['plan']) => {
    out: { buffer: ArrayBuffer };
  };
  const answer = work(data.plan);
  postMessage(answer, { transfer: [answer.out.buffer] });
});
