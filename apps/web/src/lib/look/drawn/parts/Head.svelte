<!-- @component A part's heading: its name, how many, its arrows and one way on. The same bones as a Row's. -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    id: string;
    title: string;
    count?: string | null;
    link?: { href: string; label: string } | null;
    /** Instead of a link: it opens the rest here, in the list with this id. */
    more?: { label: string; open: boolean; list: string; press: () => void } | null;
    lead?: string | null;
    arrows?: Snippet;
    level?: 2 | 3;
  }

  const { id, title, count = null, link = null, more = null, lead = null, arrows, level = 2 }: Props = $props();
</script>

<header class="row__h">
  <svelte:element this={`h${level}`} {id}>{title}</svelte:element>
  {#if count}<span class="row__n">{count}</span>{/if}
  <span class="row__s"></span>
  {@render arrows?.()}
  {#if more}
    <button class="row__m ink-under" type="button" aria-expanded={more.open} aria-controls={more.list} onclick={more.press}>{more.label}</button>
  {:else if link}<a class="row__m ink-under" href={link.href}>{link.label}</a>{/if}
  {#if lead}<p>{lead}</p>{/if}
</header>
