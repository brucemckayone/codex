/** Sending a page: a phone's own sheet, else the address, copied. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { share } from './share';

const WHAT = { title: 'Held', url: 'http://space.test/content/held' };
const sheet = vi.fn<(what: unknown) => Promise<void>>();
const writeText = vi.fn<(text: string) => Promise<void>>();
let finger = true;

beforeEach(() => {
  finger = true;
  sheet.mockReset().mockResolvedValue();
  writeText.mockReset().mockResolvedValue();
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: finger && query.includes('coarse'),
  }));
  vi.stubGlobal('navigator', { share: sheet, clipboard: { writeText } });
});
afterEach(() => vi.unstubAllGlobals());

it('opens the sheet under a finger, and copies nothing', async () => {
  expect(await share(WHAT)).toBe('sent');
  expect(sheet).toHaveBeenCalledWith(WHAT);
  expect(writeText).not.toHaveBeenCalled();
});

it('says nothing went wrong when they put the sheet away', async () => {
  sheet.mockRejectedValue(new DOMException('away', 'AbortError'));
  expect(await share(WHAT)).toBe('dropped');
  expect(writeText).not.toHaveBeenCalled();
});

it('copies the address when the sheet will not open', async () => {
  sheet.mockRejectedValue(new DOMException('no', 'NotAllowedError'));
  expect(await share(WHAT)).toBe('copied');
  expect(writeText).toHaveBeenCalledWith(WHAT.url);
});

it('copies at once on a computer, though it has a sheet', async () => {
  finger = false;
  expect(await share(WHAT)).toBe('copied');
  expect(sheet).not.toHaveBeenCalled();
});

it('says so when it could not be copied', async () => {
  finger = false;
  writeText.mockRejectedValue(new Error('refused'));
  expect(await share(WHAT)).toBe('failed');
});

it('copies by hand where there is no clipboard, and leaves nothing behind', async () => {
  finger = false;
  vi.stubGlobal('navigator', {});
  const copy = vi.fn(() => true);
  Object.assign(document, { execCommand: copy });
  expect(await share(WHAT)).toBe('copied');
  copy.mockReturnValue(false);
  expect(await share(WHAT)).toBe('failed');
  expect(document.querySelector('textarea')).toBeNull();
});
