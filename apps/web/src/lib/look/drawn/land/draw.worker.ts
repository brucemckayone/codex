/** Works out one part of the front page's picture, away from it (`./jobs`). */
import { body } from './body';
import type { Asked } from './crew';
import { ending } from './ending';
import { fieldOf, fromTheTop } from './field-of';
import { halvesOf } from './halves';
import { hills } from './hills';
import type { Jobs } from './jobs';
import { press } from './pressed';
import { roots } from './roots';
import { markOf } from './tail';

const halved = <A extends { out: Float32Array<ArrayBuffer> }>(answer: A) => ({
  ...answer,
  out: halvesOf(answer.out),
});

const JOBS: Jobs = {
  mark: markOf,
  word: (plan) => halved(fromTheTop(fieldOf(plan))),
  press,
  roots: (plan) => halved(roots(plan)),
  hills: (plan) => halved(hills(plan)),
  someone: ({ n, way }) => halved(body(n, way)),
  ending: (plan) => halved(ending(plan)),
};

addEventListener('message', ({ data }: MessageEvent<Asked<Jobs>>) => {
  const work = JOBS[data.what] as (plan: Asked<Jobs>['plan']) => {
    out: { buffer: ArrayBuffer };
  };
  const answer = work(data.plan);
  postMessage(answer, { transfer: [answer.out.buffer] });
});
