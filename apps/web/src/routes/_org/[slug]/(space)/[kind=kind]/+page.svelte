<!--
  Watch, Listen or Read (Codex-4mxee.6.1), for someone inside; a visitor
  never reaches here (the load sends them to Explore).

  Drawn from the org's sets (Codex-4mxee.10.9): each part the browser's copy
  holds (`$lib/org-copy`), else the frame's (the server's first paint reads
  these, and the copy is taken from them before this first renders, so both
  draw the same). A refresh of the copy redraws the place in
  place. Here, never in its load, it remembers the kind for Browse.

  Keyed on the kind, as an each-of-one (never an `{#if}`: Svelte's async
  mode can re-render an `{#if}` child with the next page's data, #724): from
  Watch to Listen the view starts afresh, its paging and scroll spy too.
-->
<script lang="ts">
  import { browser } from '$app/environment';
  import { page } from '$app/state';
  import { followingStore } from '$lib/client/following.svelte';
  import KindView from '$lib/components/kinds/KindView.svelte';
  import { orgCopy } from '$lib/org-copy/org-copy.svelte';
  import { placeSets } from '$lib/org-copy/place-sets';
  import { kindViewOf, lastKindCookie } from '$lib/org-copy/sets';
  import * as m from '$paraglide/messages';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const TITLE = {
    watch: m.frame_kind_watch,
    listen: m.frame_kind_listen,
    read: m.frame_kind_read,
  } as const;

  const orgId = $derived(data.org.id);
  const view = $derived.by(() => {
    // Each part the copy's, else the frame's (it brings the parts drawn here).
    const sets = placeSets(data.org, data);
    return kindViewOf(
      { catalogue: sets.now('catalogue'), standing: sets.now('standing') },
      data.kind,
      browser && followingStore.has(orgId) ? followingStore.get(orgId) : undefined
    );
  });
  // The sets' first read failed and nothing is held: the box offers a retry.
  const retry = $derived(
    view.read.ok
      ? undefined
      : () => orgCopy.refresh({ id: data.org.id, slug: data.org.slug }, ['catalogue', 'standing'])
  );

  $effect(() => {
    document.cookie = lastKindCookie(data.kind, page.url.protocol === 'https:');
  });
</script>

<svelte:head>
  <title>{TITLE[data.kind]()} | {data.org.name}</title>
</svelte:head>

{#each [view] as shown (shown.kind)}
  <KindView
    data={shown}
    orgSlug={data.org.slug}
    topicHref={(slug) => `/topics/${encodeURIComponent(slug)}`}
    onRetry={retry}
  />
{/each}
