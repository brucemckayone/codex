/**
 * Which page draws this portal: the space's look and the portal's own choice
 * (`$lib/components/portal-page/drawn`), or null for today's page. Everything
 * else is the server load's, handed on untouched.
 */
import { drawnSalesPage } from '$lib/components/portal-page/drawn';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
  const { org } = await event.parent();
  return {
    ...event.data,
    drawn: await drawnSalesPage(event, org, event.data.coursePage.page.design),
  };
};
