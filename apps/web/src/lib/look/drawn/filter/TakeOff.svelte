<!--
  @component What is on, over the list: words you press to take one off, and
  Clear when there is more than one. Nothing on is nothing here.

  Pressed by keyboard, the one that goes hands the focus to the next, and the
  last of them to whatever `after` names.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import type { Taken } from './filter.svelte';

  interface Props {
    taken: readonly Taken[];
    /** The address with none of them on. */
    clear: string;
    replace?: boolean;
    after?: () => HTMLElement | null | undefined;
  }

  const { taken, clear, replace = false, after }: Props = $props();

  let row = $state<HTMLElement | null>(null);
  let pressed = false;
  $effect(() => {
    void taken;
    if (!pressed) return;
    pressed = false;
    void tick().then(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      (row?.querySelector('a') ?? after?.())?.focus({ preventScroll: true });
    });
  });
</script>

{#if taken.length > 0}
  <p class="fl-w" bind:this={row}>
    {#each taken as one (one.key)}
      <a
        href={one.href}
        data-sveltekit-noscroll
        data-sveltekit-keepfocus
        data-sveltekit-replacestate={replace ? '' : undefined}
        onclick={() => (pressed = true)}
      ><span class="hid">{m.drawn_filter_off()}</span>{' '}{one.label}<Icon name="close" /></a>
    {/each}
    {#if taken.length > 1}
      <a
        class="fl-w__all"
        href={clear}
        data-sveltekit-noscroll
        data-sveltekit-keepfocus
        data-sveltekit-replacestate={replace ? '' : undefined}
        onclick={() => (pressed = true)}
      >{m.yl_clear()}</a>
    {/if}
  </p>
{/if}
