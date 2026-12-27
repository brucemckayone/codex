/**
 * Draws one cover for one ground, away from the page: it takes a second or
 * two on a quiet computer and longer on a phone, and the page has to stay
 * free to use meanwhile.
 */
import type { CoverEngravingGround } from '@codex/validation/pure';
import { bringDown } from './bring-down';
import { engrave } from './engrave';
import { INKS } from './inks';

/** `rgb` is the photograph at twice `width` by `height`. */
export interface DrawingAsk {
  readonly rgb: Uint8Array<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
  readonly ground: CoverEngravingGround;
}

/** RGBA, `width` by `height`. */
export type DrawingAnswer = Uint8ClampedArray<ArrayBuffer>;

addEventListener('message', ({ data }: MessageEvent<DrawingAsk>) => {
  const { rgb, width, height, ground } = data;
  const inks = INKS[ground];
  // The lines are fine, so it is drawn at twice the size and brought down.
  const drawn = engrave(rgb, width * 2, height * 2, { ground, inks });
  const answer: DrawingAnswer = bringDown(drawn, width, height, inks);
  postMessage(answer, { transfer: [answer.buffer] });
});
