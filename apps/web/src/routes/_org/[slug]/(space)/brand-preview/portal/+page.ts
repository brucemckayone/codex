/**
 * A portal's sales page beside its creator, in the portal maker. Which page
 * draws it is in the address, so its parts load as the public page's do
 * (`journeys/[journeySlug]/+page.ts`); what it draws comes from the maker, in
 * messages, and is on nobody's server.
 */
import { drawnSalesPage } from '$lib/components/portal-page/drawn';
import { TODAY } from '$lib/portal-maker/visitor';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
  const page = event.url.searchParams.get('page');
  return {
    page,
    drawn: page === TODAY ? null : await drawnSalesPage(event, { page }),
  };
};
