<!--
  @component A portal as a card, in a row of them: its engraving, what it
  holds, and how far they are in it or how it is had. One of theirs opens
  inside; another opens the page that shows it.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import Engraving from '../parts/Engraving.svelte';
  import Icon from '../parts/Icon.svelte';
  import Line from '../parts/Line.svelte';
  import { whatPortal } from '../say';
  import type { Door } from './doors';

  /** `on`: it stands in the dark, whatever the theme. */
  const { door, level = 3, on = 'page' }: { door: Door; level?: 2 | 3 | 4; on?: 'page' | 'dark' } = $props();
  const uid = $props.id();

  const portal = $derived(door.portal);
  const mine = $derived(door.mine);
  const href = $derived(
    buildJourneyUrl(page.url, { slug: portal.slug, id: portal.pageId }, { surface: mine ? 'dashboard' : 'sales' })
  );
  /** Its place has a photograph's tone until the drawing is in, and its sign when there is none: never a hole. */
  let place = $state<HTMLElement>();
  let came = $state(false);
  let lost = $state(false);
  const drawn = $derived(!lost && !!(portal.coverEngraving || portal.coverImageUrl));
  $effect(() => {
    // In already, before this page could hear it land.
    if ([...(place?.querySelectorAll('img') ?? [])].some((img) => img.complete && img.naturalWidth > 0)) came = true;
  });
  const at = $derived(mine && mine.totalPractices > 0 ? mine.completedPractices / mine.totalPractices : null);
</script>

<article class="cd cd--wide" data-id={portal.pageId}>
  <span
    class="cd__p cd__p--art"
    class:ink-edge={!came}
    data-waits={drawn && !came ? '' : undefined}
    data-travels="drawing:portal/{portal.courseId}"
    bind:this={place}
    onloadcapture={() => (came = true)}
  >
    {#if drawn}
      <Engraving engraving={portal.coverEngraving} cover={portal.coverImageUrl} {on} sizes="(max-width: 43.75rem) 74vw, 17rem" onlost={() => (lost = true)} />
    {:else}
      <span class="cd__none"><Icon name="portals" /></span>
    {/if}
  </span>
  {#if at}
    <span class="cd__at" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at * 100)} aria-label={m.card_progress_label({ title: portal.title })}>
      <Line {at} />
    </span>
  {/if}
  <svelte:element this={`h${level}`} class="cd__t">
    <a class="cd__a" {href} data-travels="words:portal/{portal.courseId}" aria-describedby="{uid}-m">{portal.title}</a>
  </svelte:element>
  <span id="{uid}-m">
    {#if mine}
      <span class="cd__m">{m.drawn_explore_far({ done: String(mine.completedPractices), total: String(mine.totalPractices) })}</span>
    {:else}
      <span class="cd__m">{whatPortal(portal.practiceCount)}</span>
      {#if door.how}<span class="cd__how">{door.how}</span>{/if}
    {/if}
  </span>
</article>
