<!--
  Back from paying. The page itself is a component, so that only the one that
  is shown is made: each asks the server again on its own.
-->
<script lang="ts">
  import type { PageData } from './$types';
  import SubscriptionSuccess from './SubscriptionSuccess.svelte';

  const { data }: { data: PageData } = $props();
</script>

<SubscriptionSuccess {data} />
