<!--
  @component You are in: a moment on the way. The page goes on by itself, and
  the link is for whoever would rather not wait. With no script it is the way.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import * as m from '$paraglide/messages';
  import { joiningOf } from './going-in.svelte';
  import Place from './Place.svelte';

  const { href, first = false, children }: { href: string; first?: boolean; children?: Snippet } = $props();
  const going = joiningOf();

  function straight(event: MouseEvent) {
    // The next page is on its way already: it is only let through.
    if (!going.who || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    going.release();
  }
</script>

<Place title={m.drawn_joining_arrived_h()} {first}>
  {#snippet say()}
    <p class="jn-lead" role="status">{@render children?.()}</p>
    <p class="jn-straight"><a {href} data-sveltekit-reload onclick={straight}>{m.drawn_joining_straight()}</a></p>
  {/snippet}
</Place>
