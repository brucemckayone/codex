<!-- The search screen, as SearchScreenHost.svelte.test.ts reads it in: how it was drawn. -->
<script lang="ts">
  import type { EarlyPress } from '../search-open';

  interface Props {
    open?: boolean;
    org: { id: string; slug: string; name: string };
    onleave?: () => void;
    early?: EarlyPress | null;
  }

  let { open = $bindable(false), early = null }: Props = $props();
  // svelte-ignore state_referenced_locally
  const drawnWith = early;
</script>

<div
  class="stub-screen"
  data-open={open ? '' : undefined}
  data-early={drawnWith?.el?.className ?? ''}
></div>
