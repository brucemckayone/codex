<!-- The frame around SearchScreenHost, as the org layout draws it: its Search button opens it. -->
<script lang="ts">
  import SearchScreenHost from '../SearchScreenHost.svelte';
  import type { SearchMotion } from '../search-motion';

  const { motion }: { motion?: SearchMotion } = $props();
  let open = $state(false);
</script>

<button type="button" class="action-bar__search" onclick={() => (open = true)}>Search</button>
<output>{open ? 'open' : 'shut'}</output>
<SearchScreenHost bind:open org={{ id: 'org-1', slug: 'bones', name: 'Bones' }} {motion} />
