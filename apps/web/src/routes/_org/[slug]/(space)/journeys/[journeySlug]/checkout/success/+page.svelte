<!--
  Back from paying for a portal: as the org's look draws it, where it has one,
  and today's everywhere else. Each is a component, so that only the one that
  is shown is made: each asks the server again on its own.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { placeSets } from '$lib/org-copy/place-sets';
  import { buildPlatformUrl } from '$lib/utils/subdomain';
  import type { PageData } from './$types';
  import JourneyCheckoutSuccess from './JourneyCheckoutSuccess.svelte';

  const { data }: { data: PageData } = $props();
</script>

{#if data.drawn}
  <data.drawn.Page
    {data}
    slug={page.params.journeySlug ?? ''}
    org={data.org}
    sets={placeSets(data.org, data)}
    paymentHistoryUrl={buildPlatformUrl(page.url, '/account/payment')}
  />
{:else}
  <JourneyCheckoutSuccess {data} />
{/if}
