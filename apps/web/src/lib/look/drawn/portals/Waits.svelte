<!--
  @component What stands while theirs, and what opens each one, are being
  read: the band, and the first of the ones to go into, by their own bones, so
  nothing moves when they come. Drawn only inside `Awaits`.
-->
<script lang="ts">
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Waiting from '../parts/Waiting.svelte';

  /** How many portals the space has: which of them are theirs is not known yet. */
  const { count }: { count: number } = $props();

  const each = $derived(Array.from({ length: Math.min(2, Math.max(0, count - 1)) }, (_, i) => i));
</script>

<Waiting shape="band" />
{#if each.length > 0}
  <div class="dr-wait pp-z" aria-hidden="true">
    <h2><Skeleton words={12} /></h2>
    <ul class="pp-g">
      {#each each as i (i)}
        <li>
          <span class="px px--big" data-side={i % 2 ? 'r' : 'l'}>
            <span class="px__p"><Skeleton class="dr-eng" width={null} height={null} order={i} /></span>
            <span class="px__w">
              <h3><Skeleton words={14} order={i} /></h3>
              <span class="px__l"><Skeleton words={52} order={i} /></span>
              <span class="px__n"><Skeleton words={26} order={i} /><b><Skeleton words={18} order={i} /></b></span>
              <span class="px__go"><Skeleton words={12} order={i} /></span>
            </span>
          </span>
        </li>
      {/each}
    </ul>
  </div>
{/if}
