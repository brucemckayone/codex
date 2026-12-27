<!--
  The org's address (Org Home epic 5, decision 3; Codex-4mxee.5.1): For you
  for someone inside (follows, bought or a member), the Front for everyone
  else (epic 12, Codex-4mxee.12.1). The load picks; `view` says which.

  For you is drawn here from the org's sets (part 10.10, Codex-4mxee.10.10):
  the load reads nothing for it. On a first page the frame awaited the
  catalogue for it, and your own half streams, as it did. With the catalogue
  not held yet (a move that beat the stream), the page waits for it.

  A keyed each-of-one, not an `{#if}`: with Svelte's async mode an `{#if}`
  child can re-render with the NEXT data before the block removes it (prod
  froze, #724). An auth change flips `view` (a sign-in in another tab
  invalidates `app:auth`, a follow from the Front itself), and the Front's
  child would then read For you's data, or the reverse. An each item keeps
  its own value until it is removed.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { browser } from '$app/environment';
  import ForYou from '$lib/components/for-you/ForYou.svelte';
  import Front from '$lib/components/front/Front.svelte';
  import { forYouOf as forYouFrom } from '$lib/for-you/for-you-of';
  import { picksCookie } from '$lib/for-you/picks';
  import { frontPageOf } from '$lib/front/front-page';
  import { orgCopy } from '$lib/org-copy/org-copy.svelte';
  import { placeSets } from '$lib/org-copy/place-sets';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // The frame's sets, taken before For you first draws and again whenever
  // the frame's load runs again, so the copy it draws from holds what the
  // server drew from (the layout keeps them only lazily, part 10.10; every
  // other place takes them in its load, `ensureDrawn`). Someone else's Front
  // brings none.
  untrack(() => {
    if (browser && data.sets) orgCopy.take(data.sets);
  });
  $effect.pre(() => {
    const sets = data.sets;
    if (browser && sets) untrack(() => orgCopy.take(sets));
  });

  /**
   * For you from the sets, for this data; null until the catalogue is held.
   * A press held open into it draws it with the same function (`forYouOf`).
   */
  function forYouOf(shown: PageData) {
    if (shown.view !== 'for-you') return null;
    return forYouFrom(shown.org, shown, { now: shown.now, picksMemory: shown.picksMemory });
  }

  const forYou = $derived(forYouOf(data));

  $effect(() => {
    if (data.view !== 'for-you') return;
    // New picks: remember the day they were first seen, in the cookie the
    // server reads to place Picked on the next first page.
    if (forYou?.remember) {
      document.cookie = picksCookie(forYou.remember, location.protocol === 'https:');
    }
    // The catalogue not held yet: bring it, and the page draws.
    if (!forYou) void placeSets(data.org, data).later('catalogue');
  });
</script>

{#each [data] as shown (shown.view)}
  {#if shown.view === 'for-you'}
    {@const view = shown === data ? forYou : forYouOf(shown)}
    <!-- Null only while a move waits for the catalogue (it beat the stream):
         nothing is drawn rather than a part that would read as "none". -->
    {#if view && shown.drawn}
      <shown.drawn.Page data={view.data} org={shown.org} user={shown.user} />
    {:else if view}
      <ForYou data={view.data} org={shown.org} user={shown.user} />
    {/if}
  {:else if shown.drawn && shown.whole}
    <shown.drawn.Page front={frontPageOf(shown.org, shown)} {...shown.whole} tiers={shown.tiers} failed={shown.failed} />
  {:else}
    <Front front={frontPageOf(shown.org, shown)} />
  {/if}
{/each}
