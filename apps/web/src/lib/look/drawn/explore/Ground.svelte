<!--
  @component Where a topic's stream goes underground: the portal that goes
  deeper, what it holds, and how far in they are or how it is had. Under it,
  the other portals in this topic, then the other streams.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { page } from '$app/state';
  import type { ForYouAccess, ForYouPortal, ForYouRead } from '$lib/for-you/types';
  import type { TopicPortal } from '$lib/topics/page';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import Engraving from '../parts/Engraving.svelte';
  import { holdsWords, howPortal } from '../say';

  interface Props {
    lead: TopicPortal;
    rest: readonly TopicPortal[];
    yours: ForYouRead<ForYouPortal[]>;
    access: ForYouRead<ForYouAccess>;
    id: string;
    /** The other streams. */
    children: Snippet;
  }

  const { lead, rest, yours, access, id, children }: Props = $props();

  const theirs = $derived(yours.ok ? yours.value : []);
  const mine = $derived(theirs.find((portal) => portal.pageId === lead.pageId) ?? null);
  /** How it is had. Said only where theirs were read: else it may be one they have. */
  const has = $derived(howPortal(lead, access, new Set(theirs.map((portal) => portal.pageId))));
  const isTheirs = (portal: TopicPortal) => theirs.some((one) => one.pageId === portal.pageId);
  const hrefOf = (portal: TopicPortal) =>
    buildJourneyUrl(page.url, { slug: portal.slug, id: portal.pageId }, { surface: isTheirs(portal) ? 'dashboard' : 'sales' });
  let lost = $state(false);
  /** As the Portals page says it: a finished one is gone back into, its path read or not. */
  const press = $derived.by(() => {
    if (!mine) return m.drawn_gate_see();
    if (mine.path?.next) return m.drawn_portal_carry();
    return mine.path || mine.status === 'completed' ? m.drawn_portal_back_in() : m.drawn_portal_open();
  });
</script>

<section class="tp-u in-dark" {id} aria-labelledby="{id}-h">
  {#if !lost && (lead.coverEngraving || lead.coverImageUrl)}
    <div class="tp-ua" data-travels="drawing:portal/{lead.courseId}">
      <Engraving on="dark" engraving={lead.coverEngraving} cover={lead.coverImageUrl} sizes="(max-width: 63.99rem) 100vw, 46rem" onlost={() => (lost = true)} />
    </div>
  {/if}
  <div class="dr-wrap">
    <div class="tp-uw">
      <p>{m.drawn_topic_deeper()}</p>
      <h2 id="{id}-h" data-travels="words:portal/{lead.courseId}">{lead.title}</h2>
      {#if lead.tagline}<p class="tp-ul">{lead.tagline}</p>{/if}
      <p>
        {#if lead.practiceCount > 0}{holdsWords(lead.practiceCount, lead.stageCount)}{/if}
        {#if mine}<b>{m.topic_you_are_in({ done: String(mine.completedPractices), total: String(mine.totalPractices) })}.</b>
        {:else if yours.ok && has.open}<b>{m.drawn_gate_open()}</b>
        {:else if yours.ok && has.words}<b>{has.words}.</b>{/if}
      </p>
      <a class="dr-btn" href={hrefOf(lead)}>{press}<span class="hid">, {lead.title}</span></a>
      {#if rest.length > 0}
        <p class="tp-ur">{m.drawn_topic_also()} {#each rest as portal, i (portal.pageId)}{i > 0 ? ', ' : ''}<a href={hrefOf(portal)}>{portal.title}</a>{/each}.</p>
      {/if}
    </div>
    {@render children()}
  </div>
</section>
