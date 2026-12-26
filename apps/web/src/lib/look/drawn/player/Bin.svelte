<!--
  @component The mark that stops it: there only while it is being moved, a
  little above the dock or the bar, so that neither is met by mistake.
-->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import { dock } from './dock-at';

  let { hot, el = $bindable() }: { hot: boolean; el: HTMLElement | null } = $props();

  const at = dock();
  const x = Math.max(48, Math.min(innerWidth - 48, at.left + at.width / 2));
</script>

<div class="small__bin" data-hot={hot ? '' : undefined} style:left="{x}px" style:top="{at.top - 76}px" aria-hidden="true" bind:this={el}>
  <Icon name="close" /><b>{m.drawn_player_small_let_stop()}</b>
</div>
