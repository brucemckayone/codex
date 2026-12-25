<!-- @component What did not work, over the form: read out as it comes. -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  const { testid, children }: { testid?: string; children: Snippet } = $props();
</script>

<div class="jn-err" role="alert" data-testid={testid}><p>{@render children()}</p></div>
