<!--
  @component A page of a space that failed: as its look draws it, where it has
  one (it comes with the look the org layout loaded), and today's everywhere
  else. Each `+error.svelte` of the space is this.
-->
<script lang="ts">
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
</script>

{#if Lost}
  <Lost space={page.data.org?.name ?? org.name} signedIn={!!page.data.user} />
{:else}
  <OrgErrorBoundary {org} />
{/if}
