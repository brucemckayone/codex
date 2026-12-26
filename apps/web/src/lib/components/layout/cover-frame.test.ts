/**
 * @vitest-environment jsdom
 *
 * A search result opens its piece as a peek: one sheet lets go of the page as
 * the other takes hold, in either order. The page stays covered throughout.
 */
import { afterEach, beforeEach, expect, test } from 'vitest';
import { coverFrame } from './cover-frame';

const inert = (selector: string) =>
  document.querySelector(selector)?.hasAttribute('inert');

beforeEach(() => {
  document.body.innerHTML =
    '<nav class="rail"></nav><main class="org-main"></main><div class="dock"></div>';
});

afterEach(() => {
  coverFrame('search', false);
  coverFrame('peek', false);
});

test('the peek takes hold before the search screen lets go: still covered', () => {
  coverFrame('search', true);
  coverFrame('peek', true);
  coverFrame('search', false);
  expect(inert('.org-main')).toBe(true);
  expect(inert('.dock')).toBe(true);

  coverFrame('peek', false);
  expect(inert('.org-main')).toBe(false);
  expect(inert('.dock')).toBe(false);
});

test('letting go twice, or without holding, does not free what another holds', () => {
  coverFrame('peek', true);
  coverFrame('search', false);
  coverFrame('search', false);
  expect(inert('.org-main')).toBe(true);
});

test('the sidebar beside the search screen stays live', () => {
  coverFrame('search', true);
  expect(inert('.rail')).toBe(false);
});

test('a visitor’s bar and foot, drawn by a look, are under it too', () => {
  document.body.innerHTML =
    '<header class="vb"></header><main class="org-main"></main><footer class="vf"></footer>';
  coverFrame('search', true);
  expect(inert('.vb')).toBe(true);
  expect(inert('.vf')).toBe(true);
  coverFrame('search', false);
  expect(inert('.vb')).toBe(false);
});
