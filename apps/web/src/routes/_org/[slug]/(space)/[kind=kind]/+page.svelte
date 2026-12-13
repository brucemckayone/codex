<!--
  Watch, Listen or Read (Codex-4mxee.6.1), for someone inside; a visitor
  never reaches here (the load sends them to Explore).

  Keyed on the kind, as an each-of-one (never an `{#if}`: Svelte's async
  mode can re-render an `{#if}` child with the next page's data, #724): from
  Watch to Listen the view starts afresh, its paging and scroll spy too.
-->
<script lang="ts">
  import KindView from '$lib/components/kinds/KindView.svelte';
  import * as m from '$paraglide/messages';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const TITLE = {
    video: m.frame_kind_watch,
    audio: m.frame_kind_listen,
    written: m.frame_kind_read,
  } as const;
</script>

<svelte:head>
  <title>{TITLE[data.type]()} | {data.org.name}</title>
</svelte:head>

{#each [data] as shown (shown.kind)}
  <KindView
    data={shown}
    orgSlug={shown.org.slug}
    topicHref={(slug) => `/topics/${encodeURIComponent(slug)}`}
  />
{/each}
