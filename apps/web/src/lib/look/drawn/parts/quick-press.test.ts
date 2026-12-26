import { beforeEach, expect, it } from 'vitest';
import { fellThrough } from './quick-press';

const at = (selector: string) => document.querySelector(selector);
const press = (selector: string, timeStamp: number, isTrusted = true) => ({
  target: at(selector),
  timeStamp,
  isTrusted,
});
let fell: ReturnType<typeof fellThrough>;

beforeEach(() => {
  document.body.innerHTML = `
    <a id="under" href="/topic">A topic</a>
    <div role="dialog"><a id="library" href="/library"><b>Library</b></a><button id="other">x</button></div>`;
  fell = fellThrough();
});

it('stops the second of two quick presses, where what it was in has gone', () => {
  expect(fell(press('#library b', 1000))).toBe(false);
  at('[role=dialog]')?.remove();
  expect(fell(press('#under', 1070))).toBe(true);
  // A third one, as quick, neither.
  expect(fell(press('#under', 1140))).toBe(true);
});

it('lets them press what was under it, once they can have seen it', () => {
  fell(press('#library', 1000));
  expect(fell(press('#under', 1400))).toBe(false);
});

it('lets every press through in what is still up', () => {
  fell(press('#library', 1000));
  expect(fell(press('#other', 1050))).toBe(false);
  expect(fell(press('#library', 1100))).toBe(false);
});

it('leaves two quick presses on the page alone, and one our own code makes', () => {
  fell(press('#under', 1000));
  expect(fell(press('#under', 1050))).toBe(false);
  fell(press('#library', 2000));
  expect(fell(press('#under', 2001, false))).toBe(false);
});
