// @vitest-environment node
/** The moves are the look's exactly as long as its frame stands. */
import { beforeEach, expect, it, vi } from 'vitest';
import { drawMoves } from './while-it-stands';

const giveBack = vi.fn();
const attach = vi.fn(() => giveBack);
vi.mock('./move', () => ({ attach: () => attach() }));
const read = () => vi.dynamicImportSettled();

beforeEach(() => vi.clearAllMocks());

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
