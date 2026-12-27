<!--
  @component The button that opens the share drawer. It is all a page has of
  it: the drawer and its stylesheet are read on the press, and what is shared
  is worked out then (`shared`), of the page as it is.
-->
<script lang="ts">
  import { type Component, type Snippet, tick } from 'svelte';
  import { toast } from '$lib/components/ui/Toast';
  import * as m from '$paraglide/messages';
  import { shareDrawer } from './drawer';
  import type { Shared } from './shared';

  interface Props {
    shared: () => Shared;
    class?: string;
    children: Snippet;
  }

  const { shared, class: className, children }: Props = $props();

  let button = $state<HTMLButtonElement>();
  let Drawer = $state.raw<Component<{ shared: Shared; open: boolean }, object, 'open'> | null>(null);
  let what = $state.raw<Shared | null>(null);
  let open = $state(false);

  async function press() {
    if (open) return;
    try {
      Drawer ??= await shareDrawer();
    } catch {
      toast.error(m.offline_could_not_reach());
      return;
    }
    if (!button?.isConnected) return;
    // The drawer gives the focus back to what has it as it opens. In Safari a
    // press gives a button none, and on a slow line the press is long over.
    button.focus({ preventScroll: true });
    what = shared();
    await tick();
    open = true;
  }
</script>

<button class={className} type="button" aria-haspopup="dialog" aria-expanded={open} onclick={press} bind:this={button}>{@render children()}</button>

<!-- An each of one, never an {#if}: in async mode its child would read the next one first. A new press is a new drawer. -->
{#each Drawer && what ? [{ Drawer, what }] : [] as one (one.what)}
  <one.Drawer shared={one.what} bind:open />
{/each}
