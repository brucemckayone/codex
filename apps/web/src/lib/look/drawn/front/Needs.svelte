<!--
  @component What somebody needs tonight, and where that is. With nothing
  read to offer, it says so and can be asked again.
-->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import type { Need } from '../pages/front';
  import Failed from '../parts/Failed.svelte';

  const { needs, more }: { needs: Need[]; more: number | null } = $props();
</script>

<header class="fp-ch"><h2>{m.drawn_front_need()}</h2></header>
{#if needs.length}
  <ul class="fp-needs">
    {#each needs as need (need.key)}
      <li><a href={need.href}><b>{need.head}</b>{#if need.name}<span>{need.name}</span>{/if}</a></li>
    {/each}
  </ul>
  {#if more}<p class="fp-needs__all"><a class="fp-btn2" href="/explore">{m.drawn_front_need_all({ count: String(more) })}</a></p>{/if}
{:else}
  <Failed say={m.drawn_front_need_failed()} />
{/if}
