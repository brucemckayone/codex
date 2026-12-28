<!--
  @component RoomySwitch

  The site's switch, with room for a finger round it: on its own it is 24 high,
  and a thumb needs 44.
-->
<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import { Switch } from '$lib/components/ui';

  const props: Omit<ComponentProps<typeof Switch>, 'class'> = $props();
</script>

<Switch {...props} class="roomy-switch" />

<style>
  :global(.roomy-switch)::after {
    position: absolute;
    inset: calc(-1 * var(--space-3));
    content: '';
  }
</style>
