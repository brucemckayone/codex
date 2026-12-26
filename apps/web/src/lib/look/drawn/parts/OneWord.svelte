<!--
  @component A page with one thing to say: back from paying, or a page that is
  not there. A title, a line or two, what it is about, and the way on; beside
  them a picture, where there is one. Its styles are in `parts.css`, so it is
  dressed wherever the look is, with nothing more to fetch.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { focusIfLost } from '$lib/utils/focus-if-lost';
  import * as m from '$paraglide/messages';

  interface Props {
    title: string;
    lines?: readonly string[];
    /** Something is on its way: a line draws itself under the words until it is here. */
    waiting?: boolean;
    /** What it is about, by name, with a word under it. */
    about?: { name: string; note?: string | null } | null;
    picture?: Snippet | null;
    /** The picture is not open yet, and opens when it is. */
    ajar?: boolean;
    /** Check again: one ask a press. */
    again?: { checking: boolean; press: () => void } | null;
    /** The ways on. */
    children?: Snippet;
    /** What stands under it all. */
    below?: Snippet | null;
  }

  const {
    title,
    lines = [],
    waiting = false,
    about = null,
    picture = null,
    ajar = false,
    again = null,
    children,
    below = null,
  }: Props = $props();

  /** A whole sentence for a title is set smaller: at full size it fills the page, and shouts. */
  const long = $derived(title.length > 40);

  // What was pressed goes when its answer comes: the title takes the focus,
  // so nobody on a keyboard is put back at the top of the page. An answer can
  // take seconds: whoever has gone on to something else since keeps it.
  let name = $state<HTMLElement | null>(null);
  let pressed = false;
  $effect(() => {
    if (again || !pressed) return;
    pressed = false;
    focusIfLost(name, null, { preventScroll: true });
  });

  function press() {
    pressed = true;
    again?.press();
  }
</script>

<div class="dr-page dr-wrap ow" class:ow--art={picture}>
  <div class="ow__in">
    <header class="dr-top" aria-live="polite">
      <h1 tabindex="-1" data-long={long || undefined} bind:this={name}>{title}</h1>
      {#each lines as line (line)}<p class="ow__p">{line}</p>{/each}
      {#if waiting}<span class="ow__wait" aria-hidden="true"></span>{/if}
    </header>
    <div class="ow__go">
      {#each about ? [about] : [] as one}
        <p class="ow__what"><b>{one.name}</b>{#if one.note}<span>{one.note}</span>{/if}</p>
      {/each}
      <div class="ow__act">
        {#each again ? [again] : [] as one}
          <!-- Never `disabled`: that would drop the focus. A press sends nothing while one is out. -->
          <button type="button" class="dr-btn" aria-busy={one.checking} onclick={press}>
            {one.checking ? m.checkout_checking() : m.checkout_check_again()}
          </button>
        {/each}
        {@render children?.()}
      </div>
    </div>
    <!-- After the way in: on a small phone the button would be behind the dock. -->
    {#each picture ? [picture] : [] as draw}
      <div class="ow__art" data-ajar={ajar || undefined}>{@render draw()}</div>
    {/each}
  </div>
  {@render below?.()}
</div>
