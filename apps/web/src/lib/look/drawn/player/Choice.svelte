<!--
  @component A few choices beside the button that asked: speed, picture, the
  sleep timer. On a phone they come up from the foot. The app's own popover
  and sheet hold them (their focus, their Escape); only the drawing is ours.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import * as Popover from '$lib/components/ui/Popover';
  import * as m from '$paraglide/messages';
  import Sheet from '../parts/Sheet.svelte';

  interface Props {
    /** What the button is called, and what its choices are. */
    label: string;
    title: string;
    /** It is not as it comes: said in colour. */
    set?: boolean;
    tool: string;
    /** Under the button, where over it would hide Play. */
    below?: boolean;
    button: Snippet;
    children: Snippet;
  }

  const { label, title, set = false, tool, below = false, button, children }: Props = $props();

  const narrow = new MediaQuery('(max-width: 63.99rem)', true);
  let open = $state(false);
</script>

{#if narrow.current}
  <button type="button" data-tool={tool} data-on={set ? '' : undefined} aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={open} onclick={() => (open = true)}>
    {@render button()}
  </button>
  <Sheet bind:open {title} dark>{@render children()}</Sheet>
{:else}
  <Popover.Root bind:open portal="body" positioning={{ placement: below ? 'bottom-start' : 'top', gutter: 8 }}>
    <Popover.Trigger data-tool={tool} data-on={set ? '' : undefined} aria-label={label} title={label}>{@render button()}</Popover.Trigger>
    <Popover.Content class="dr-over in-dark pl-pop" aria-label={title || m.drawn_player_choice()}>{@render children()}</Popover.Content>
  </Popover.Root>
{/if}
