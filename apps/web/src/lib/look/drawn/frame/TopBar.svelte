<!--
  @component The phone's top bar (below 1024): the mark and name, which lead
  to For you, and the Menu. It lies on the page, takes paper of its own once
  the page is scrolled, and leaves as the dock draws in. A Tab into it brings
  it back.
-->
<script lang="ts">
  import { dueBadgeLabel } from '$lib/membership/payment-due';
  import * as m from '$paraglide/messages';
  import Dot from './Dot.svelte';
  import { drawIn } from './draw-in.svelte';
  import Mark from './Mark.svelte';

  interface Props {
    org: { name: string };
    /** The Menu's id, and whether it is open. */
    menu: string;
    open: boolean;
    onMenu: () => void;
    /** How many payments need them. */
    due?: number;
  }

  const { org, menu, open, onMenu, due = 0 }: Props = $props();
  const uid = $props.id();
</script>

<header
  class="dr-bar dr-lift"
  data-lifted={drawIn.lifted ? '' : undefined}
  onfocusin={drawIn.onfocusin}
  {@attach drawIn.follow}
>
  <a class="dr-me" href="/"><Mark /><span>{org.name}</span></a>
  <button
    type="button"
    class="dr-burger"
    aria-haspopup="dialog"
    aria-expanded={open}
    aria-controls={menu}
    aria-describedby={due > 0 ? `${uid}-due` : undefined}
    onclick={onMenu}
  >
    <i aria-hidden="true"></i><span>{m.drawn_menu()}</span>
    {#each due > 0 ? [due] : [] as count (count)}
      <Dot kind="due" id="{uid}-due" label={dueBadgeLabel(count)} />
    {/each}
  </button>
</header>
