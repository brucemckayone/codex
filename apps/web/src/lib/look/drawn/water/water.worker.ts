/** Works out one part of Explore's drawing, away from the page (`./jobs`). */
import type { Asked } from '../land/crew';
import { halvesOf } from '../land/halves';
import { markOf } from '../land/tail';
import type { Jobs } from './jobs';
import { quiet } from './quiet';
import { banks, buffersOf, edges, flow } from './streams';

const JOBS: Jobs = {
  mark: markOf,
  quiet,
  run: ({ plan, share, count, W, H, cell }) => {
    const water = flow(plan);
    const out = edges(water, share, count);
    const bank = banks({ ...water, out, W, H, cell });
    return { flow: water, out, bank: { ...bank, out: halvesOf(bank.out) } };
  },
};

addEventListener('message', ({ data }: MessageEvent<Asked<Jobs>>) => {
  const work = JOBS[data.what] as (
    plan: Asked<Jobs>['plan']
  ) => { out: { buffer: ArrayBuffer } } & Partial<
    Pick<ReturnType<Jobs['run']>, 'flow' | 'bank'>
  >;
  const answer = work(data.plan);
  postMessage(answer, {
    transfer: [
      answer.out.buffer,
      ...(answer.bank ? [answer.bank.out.buffer] : []),
      ...(answer.flow ? buffersOf(answer.flow) : []),
    ],
  });
});
