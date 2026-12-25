/**
 * A drawn sales page as the server sends it, before any script has run. It
 * goes through the shell, so its words are made from the same page data the
 * route hands over. For tests that run without a browser.
 */
import { JSDOM } from 'jsdom';
import type { Component } from 'svelte';
import { render } from 'svelte/server';
import type { SalesInput } from '$lib/portals/sales/chapters';
import type { DrawnPageId } from '$lib/portals/sales/drawn-pages';
import type { DrawnPageProps } from '../props';
import SalesPage from '../SalesPage.svelte';

export const CHECKOUT = '/journeys/the-descent/checkout';

export function serverPage(
  Page: Component<DrawnPageProps>,
  input: SalesInput,
  over: { signedIn?: boolean; builder?: string | null } = {}
) {
  const { body } = render(SalesPage, {
    props: {
      drawn: {
        id: 'touch' satisfies DrawnPageId,
        Shell: SalesPage,
        Page,
        sheets: [],
      },
      input,
      signedIn: false,
      checkout: CHECKOUT,
      sellPreview: Promise.resolve(null),
      builder: null,
      path: '/journeys/the-descent',
      ...over,
    },
  });
  const { document } = new JSDOM(body).window;
  const read = (el: Element | null | undefined) => {
    // As it is read out: without the second copy of the words that are written twice.
    const copy = el?.cloneNode(true) as Element | undefined;
    for (const twin of copy?.querySelectorAll('[aria-hidden]') ?? [])
      twin.remove();
    return copy?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  };
  return {
    document,
    all: (selector: string) => [...document.querySelectorAll(selector)],
    text: (selector = 'body') => read(document.querySelector(selector)),
    read,
  };
}
