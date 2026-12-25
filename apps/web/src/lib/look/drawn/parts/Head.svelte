<!-- @component A part's heading: its name, how many, its arrows and one way on. The same bones as a Row's. -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    id: string;
    title: string;
    count?: string | null;
    link?: { href: string; label: string } | null;
    lead?: string | null;
    arrows?: Snippet;
    level?: 2 | 3;
  }

  const { id, title, count = null, link = null, lead = null, arrows, level = 2 }: Props = $props();
</script>

<header class="row__h">
  <svelte:element this={`h${level}`} {id}>{title}</svelte:element>
  {#if count}<span class="row__n">{count}</span>{/if}
  <span class="row__s"></span>
  {@render arrows?.()}
  {#if link}<a class="row__m ink-under" href={link.href}>{link.label}</a>{/if}
  {#if lead}<p>{lead}</p>{/if}
</header>
