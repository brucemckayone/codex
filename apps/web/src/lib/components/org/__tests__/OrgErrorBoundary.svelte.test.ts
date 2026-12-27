/**
 * What somebody sees when a page of a space fails. Its Home went to
 * `/<slug>`, which on the space's own subdomain is a page that is not there:
 * the way out of an error led to a second one.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrganizationData } from '$lib/types';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const page = vi.hoisted(() => ({
  status: 404,
  error: null as { message: string } | null,
  data: {},
}));
vi.mock('$app/state', () => ({ page }));

const { default: OrgErrorBoundary } = await import(
  '../OrgErrorBoundary.svelte'
);

/** As the space's own error pages hand it over: the slug, and little else. */
const org: OrganizationData = {
  id: '',
  slug: 'acme',
  name: 'acme',
  description: '',
  logoUrl: null,
  brandColors: { primary: '#000', secondary: '#000', accent: '#000' },
};

let shown: ReturnType<typeof mount> | null = null;

function actions(status: number, message: string | null = null) {
  page.status = status;
  page.error = message ? { message } : null;
  shown = mount(OrgErrorBoundary, { target: document.body, props: { org } });
  flushSync();
  return [
    ...document.body.querySelectorAll<HTMLElement>('.error-actions > *'),
  ].map((el) => [el.textContent?.trim(), el.getAttribute('href')]);
}

afterEach(() => {
  if (shown) unmount(shown);
  shown = null;
});

describe('the way out of a space page that failed', () => {
  it('goes to the front of the space, which is `/` on its subdomain', () => {
    expect(actions(404)).toEqual([
      ['Go Home', '/'],
      ['Go Back', null],
    ]);
  });

  it.each([
    500, 502, 503,
  ])('offers Try again first for a %i, which may well work a moment later', (status) => {
    expect(actions(status)).toEqual([
      ['Try Again', null],
      ['Go Home', '/'],
      ['Go Back', null],
    ]);
  });

  it.each([401, 403])('sends a %i to sign in, with no Try again', (status) => {
    expect(actions(status)).toEqual([
      ['Sign In', '/login'],
      ['Go Back', null],
    ]);
  });

  it('says a 503 is ours, and what could not be opened', () => {
    actions(503, 'This portal could not be opened just now.');
    const words = document.body.textContent ?? '';
    expect(words).toContain('Not available just now');
    expect(words).toContain('This portal could not be opened just now.');
    expect(words).not.toContain('unknown');
  });
});
