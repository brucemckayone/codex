/** Works out where a drawing goes quiet, away from the page (`hushed` in `./crew`). */
import { type HushPlan, hush } from './hush';

addEventListener('message', ({ data }: MessageEvent<{ plan: HushPlan }>) => {
  const answer = hush(data.plan);
  postMessage(answer, { transfer: [answer.out.buffer] });
});
