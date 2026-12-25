/** Works out one part of the picture, away from the page (`./jobs`). */
import { body } from './body';
import { ending } from './ending';
import { fieldOf } from './field-of';
import { hills } from './hills';
import { hush } from './hush';
import type { Asked, Jobs } from './jobs';
import { press } from './pressed';
import { roots } from './roots';

const JOBS: Jobs = {
  field: fieldOf,
  hush,
  press,
  roots,
  hills,
  someone: ({ n, way }) => body(n, way),
  ending,
};

addEventListener('message', ({ data }: MessageEvent<Asked>) => {
  const work = JOBS[data.what] as (plan: Asked['plan']) => {
    out: { buffer: ArrayBuffer };
  };
  const answer = work(data.plan);
  postMessage(answer, { transfer: [answer.out.buffer] });
});
