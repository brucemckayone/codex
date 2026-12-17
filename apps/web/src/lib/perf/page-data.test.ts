import { describe, expect, it } from 'vitest';
import { pageDataBytes } from './page-data';

/**
 * Bodies shaped as SvelteKit sends them: the nodes line (layouts, then the
 * page, last), then one line per streamed chunk. A promise is
 * `["Promise", i]`, with the chunk id in slot `i` of the same array.
 */
const bytes = (text: string) => new TextEncoder().encode(text).byteLength;

const layout = {
  type: 'data',
  data: [{ org: 1, viewer: 2 }, 'org', ['Promise', 3], 1],
};
const page = {
  type: 'data',
  data: [{ pieces: 1, topics: 2 }, [], ['Promise', 3], 2],
};
const layoutChunk = {
  type: 'chunk',
  id: 1,
  data: ['a layout chunk, not the page'],
};
const pageChunk = {
  type: 'chunk',
  id: 2,
  data: [{ items: 1, more: 2 }, [], ['Promise', 3], 3],
};
const nestedChunk = { type: 'chunk', id: 3, data: ['nested'] };

const body = (nodes: unknown[], chunks: unknown[]) =>
  [
    JSON.stringify({ type: 'data', nodes }),
    ...chunks.map((c) => JSON.stringify(c)),
    '',
  ].join('\n');

describe('pageDataBytes', () => {
  it("counts the page's node and every chunk reachable from it, not the layout's", () => {
    const text = body([layout, page], [layoutChunk, pageChunk, nestedChunk]);
    expect(pageDataBytes(text)).toBe(
      bytes(JSON.stringify(page)) +
        bytes(JSON.stringify(pageChunk)) +
        bytes(JSON.stringify(nestedChunk))
    );
  });

  it('counts a page with no promises as its node alone', () => {
    const still = { type: 'data', data: [{ title: 1 }, 'Hello'] };
    expect(pageDataBytes(body([layout, still], [layoutChunk]))).toBe(
      bytes(JSON.stringify(still))
    );
  });

  it('refuses a body whose page node was skipped, so a layout-only body cannot pass', () => {
    // What `?x-sveltekit-invalidated=01` returns: the layout, the page skipped.
    const text = body([layout, { type: 'skip' }], [layoutChunk]);
    expect(() => pageDataBytes(text)).toThrow(/"skip", not data/);
  });

  it('refuses an empty body', () => {
    expect(() => pageDataBytes('')).toThrow(/empty/);
  });
});
