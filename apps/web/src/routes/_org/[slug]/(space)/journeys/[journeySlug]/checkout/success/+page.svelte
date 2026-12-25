<!--
  Back from paying. The page itself is a component, so that only the one that
  is shown is made: each asks the server again on its own.
-->
<script lang="ts">
  import type { PageData } from './$types';
  import JourneyCheckoutSuccess from './JourneyCheckoutSuccess.svelte';

  const { data }: { data: PageData } = $props();
</script>

<JourneyCheckoutSuccess {data} />
