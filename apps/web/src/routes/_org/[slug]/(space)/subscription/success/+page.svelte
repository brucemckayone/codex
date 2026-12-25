<!--
  Back from paying for a membership: as the org's look draws it, where it has
  one, and today's everywhere else. Each is a component, so that only the one
  that is shown is made: each asks the server again on its own.
-->
<script lang="ts">
  import { placeSets } from '$lib/org-copy/place-sets';
  import type { PageData } from './$types';
  import SubscriptionSuccess from './SubscriptionSuccess.svelte';

  const { data }: { data: PageData } = $props();
</script>

{#if data.drawn}
  <data.drawn.Page
    verification={data.verification}
    verifyFailed={data.verifyFailed}
    org={data.org}
    sets={placeSets(data.org, data)}
  />
{:else}
  <SubscriptionSuccess {data} />
{/if}
