/**
 * A portal that was published from the maker is changed there. Neither of the
 * builder's two pages is ever shown for it: whoever opens one from an old link
 * is on the maker's own step instead, and back leads to where they came from.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const goto = vi.hoisted(() => vi.fn());
const session = vi.hoisted(() => ({ load: 'maker' }));
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto }));
vi.mock(
  '$app/state',
  () => import('$lib/components/support/__fixtures__/app-state.mock.svelte')
);
vi.mock('$lib/remote/journeys.remote', () => ({
  getCourseCurriculum: () => ({
    current: { courseId: 'c1', inMaker: true, stages: [] },
    error: undefined,
    loading: false,
  }),
  listCurriculumContentOptions: () => ({ current: [], loading: false }),
}));
vi.mock('$lib/components/page-builder/editor/builder-session.svelte', () => ({
  createBuilderSession: () => session,
}));
vi.mock('$lib/components/page-builder/editor/BuilderShell.svelte', () => ({
  default: () => {
    document.body.append('THE BUILDER');
  },
}));

import { setPage } from '$lib/components/support/__fixtures__/app-state.mock.svelte';
import PageEditor from '../../page/+page.svelte';
import CurriculumPage from '../+page.svelte';

let component: ReturnType<typeof mount> | null = null;
beforeEach(() => goto.mockReset());
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

describe('a portal of the maker, in the old builder', () => {
  test.each([
    ['page', PageEditor, 'page'],
    ['curriculum', CurriculumPage, 'path'],
  ])('its %s is the maker’s own step', (from, component_, step) => {
    setPage(`/studio/journeys/page-1/${from}`, { id: 'page-1' });
    component = mount(component_ as typeof PageEditor, {
      target: document.body,
      props: { data: { org: { name: 'MARROW' } } } as never,
    });
    flushSync();
    expect(goto.mock.calls).toEqual([
      [`/studio/portals/page-1/${step}`, { replaceState: true }],
    ]);
    expect(document.body.textContent).not.toContain('THE BUILDER');
    expect(document.querySelector('.ce__tree, .ce__stage')).toBeNull();
    // On its way out it waits: it doesn't say that the path is empty.
    if (from === 'curriculum')
      expect(document.querySelector('.ce__loading')).not.toBeNull();
  });
});
