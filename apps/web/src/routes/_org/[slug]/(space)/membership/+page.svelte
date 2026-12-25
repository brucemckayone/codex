<!--
  Your membership (Codex-4mxee.10.7), for someone inside; a visitor never
  reaches here (the load sends them to /pricing). Not for search engines.
-->
<script lang="ts">
  import MembershipPage from '$lib/components/membership/MembershipPage.svelte';
  import { placeSets } from '$lib/org-copy/place-sets';
  import * as m from '$paraglide/messages';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>{m.membership_page_title()} | {data.org.name}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

{#if data.drawn}
  <data.drawn.Page {data} org={data.org} sets={placeSets(data.org, data)} />
{:else}
  <MembershipPage {data} orgId={data.org.id} orgName={data.org.name} />
{/if}
