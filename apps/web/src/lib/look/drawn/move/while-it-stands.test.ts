// @vitest-environment node
/** The moves are the look's exactly as long as its frame stands. */
import { beforeEach, expect, it, vi } from 'vitest';
import { drawMoves, landMove } from './while-it-stands';

const giveBack = vi.fn();
const attach = vi.fn(() => giveBack);
const landNow = vi.fn();
vi.mock('./move', () => ({ attach: () => attach(), landNow: () => landNow() }));
const read = () => vi.dynamicImportSettled();

beforeEach(() => vi.clearAllMocks());

it('ends what is moving when a page asks, and nothing before the engine is here', async () => {
  landMove();
  const end = drawMoves();
  await read();
  expect(landNow).not.toHaveBeenCalled();
  landMove();
  expect(landNow).toHaveBeenCalledTimes(1);
  end();
});

it('takes them once the engine is here, and gives them back when the frame goes', async () => {
  const end = drawMoves();
  expect(attach).not.toHaveBeenCalled();
  await read();
  expect(attach).toHaveBeenCalledTimes(1);
  expect(giveBack).not.toHaveBeenCalled();
  end();
  expect(giveBack).toHaveBeenCalledTimes(1);
});

it('never takes them for a frame that went before the engine came', async () => {
  drawMoves()();
  await read();
  expect(attach).not.toHaveBeenCalled();
});
