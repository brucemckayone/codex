<!-- @component Explore while its shelves are on their way: the same words at its head, and shapes the size of what lands. -->
<script lang="ts">
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Waiting from '../parts/Waiting.svelte';
  import { STREAMS } from './order';
  import { whichWay } from './which-way.svelte';

  const way = whichWay();
  const each = Array.from({ length: STREAMS }, (_, i) => i);
</script>

<div class="xp-top">
  <div class="dr-wrap">
    <header class="dr-top xp-h">
      <h1>{way.words}</h1>
      <p class="xp-say" aria-hidden="true"><Skeleton words={56} /></p>
    </header>
    <ul class="xp-ts" style:--xp-n={STREAMS} aria-hidden="true">
      {#each each as i (i)}
        <li><span class="xp-t"><b><Skeleton words={9} order={i} /></b><span><Skeleton words={11} order={i} /></span></span></li>
      {/each}
    </ul>
  </div>
</div>
<div class="xp-find" aria-hidden="true"><div class="dr-wrap"><span class="xp-c xp-c--wait"><Skeleton words={24} /></span></div></div>
<div class="dr-wrap xp-b"><div class="xp-l"><Waiting /><Waiting /></div></div>
