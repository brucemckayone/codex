/**
 * A space's error page. Its way home is the front of the space it stands in:
 * a space has an address of its own, where `/<slug>` is no page at all, so
 * that link used to lead from one "Page not found" to another.
 */
import { afterEach, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const state = vi.hoisted(() => ({
  page: {
    status: 404,
    error: { message: 'Content not found' },
    data: {} as { org?: { name: string } },
  },
}));
vi.mock('$app/state', () => state);

import OrgErrorBoundary from './OrgErrorBoundary.svelte';

let component: ReturnType<typeof mount> | null = null;

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  state.page.data = {};
});

// A failed page's own route knows only the address's word for the space.
test.each([
  ['its name, where the layout read it', { org: { name: 'MARROW' } }, 'MARROW'],
  ['the word it was handed, where nothing was read', {}, 'of-blood-and-bones'],
])('the tab says whose page it is: %s', (_, data, whose) => {
  state.page.status = 404;
  state.page.data = data;
  component = mount(OrgErrorBoundary, {
    target: document.body,
    props: {
      org: { slug: 'of-blood-and-bones', name: 'of-blood-and-bones' } as never,
    },
  });
  flushSync();
  expect(document.title.split(' | ')[1]).toBe(whose);
});

test.each([404, 500, 503])('%i: home is the front of this space', (status) => {
  state.page.status = status;
  component = mount(OrgErrorBoundary, {
    target: document.body,
    props: { org: { slug: 'of-blood-and-bones', name: 'x' } as never },
  });
  flushSync();
  expect(
    document.querySelector('.org-error-page a')?.getAttribute('href')
  ).toBe('/');
});
