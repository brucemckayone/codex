/** Works out one part of the front page's picture, away from it (`./jobs`). */
import { body } from './body';
import type { Asked } from './crew';
import { ending } from './ending';
import { fieldOf } from './field-of';
import { hills } from './hills';
import type { Jobs } from './jobs';
import { press } from './pressed';
import { roots } from './roots';

const JOBS: Jobs = {
  field: fieldOf,
  press,
  roots,
  hills,
  someone: ({ n, way }) => body(n, way),
  ending,
};

addEventListener('message', ({ data }: MessageEvent<Asked<Jobs>>) => {
  const work = JOBS[data.what] as (plan: Asked<Jobs>['plan']) => {
    out: { buffer: ArrayBuffer };
  };
  const answer = work(data.plan);
  postMessage(answer, { transfer: [answer.out.buffer] });
});
