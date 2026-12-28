<!--
  @component A page of a space that failed: as its look draws it, where it has
  one (it comes with the look the org layout loaded), and today's everywhere
  else. Each `+error.svelte` of the space is this.
-->
<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import type { Look } from '$lib/look/frame';
  import type { OrganizationData } from '$lib/types';
  import OrgErrorBoundary from './OrgErrorBoundary.svelte';

  const given = $derived(page.data.look as Look | null | undefined);
  // A page that is the whole window by itself has no part for this, and may
  // have brought the visitors' frame for it.
  const look = $derived(given && 'lost' in given && given.lost ? given.lost : given);
  const Lost = $derived(look && 'Lost' in look ? look.Lost : null);

  // The page's own load failed, so today's page is given the least it needs.
  const org = $derived<OrganizationData>({
    id: '',
    slug: page.params.slug ?? '',
    name: page.params.slug ?? '',
    description: '',
    logoUrl: null,
    brandColors: {
      primary: '#e94560',
      secondary: '#1a1a2e',
      accent: '#ff6b6b',
    },
  });

  // A portal that isn't at this address may have left it, and only the server's
  // hook leads on to where it is (`$lib/server/journeys/moved-portal`). It
  // doesn't see a move inside the app, such as a press on a link that somebody
  // typed into a text long ago, so that page is loaded once as a whole. What
  // comes back is an `enter`, whatever it says, so there is no second time.
  afterNavigate(({ type }) => {
    if (type === 'enter' || page.status !== 404) return;
    if (page.params.journeySlug && navigator.onLine) location.reload();
  });
</script>

{#if Lost}
  <Lost space={page.data.org?.name ?? org.name} signedIn={!!page.data.user} />
{:else}
  <OrgErrorBoundary {org} />
{/if}
