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
  import { closedOf } from '../closed';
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
  const urlOf = (portal: TopicPortal, surface: 'dashboard' | 'sales') =>
    buildJourneyUrl(page.url, { slug: portal.slug, id: portal.pageId }, { surface });
  /** One of theirs that is closed to them now, and what may be offered for it. */
  const closed = (portal: TopicPortal) => {
    const card = theirs.find((one) => one.pageId === portal.pageId);
    return card ? closedOf(card, access, urlOf(portal, 'sales')) : null;
  };
  /** Where it leads; null where nothing may be offered: a payment holds it, or nobody said why. */
  const hrefOf = (portal: TopicPortal): string | null => {
    const shut = closed(portal);
    if (shut) return shut.offer?.href ?? null;
    return urlOf(portal, theirs.some((one) => one.pageId === portal.pageId) ? 'dashboard' : 'sales');
  };
  const shut = $derived(closed(lead));
  const way = $derived(hrefOf(lead));
  let lost = $state(false);
  /** As the Portals page says it: a finished one is gone back into, its path read or not. */
  const press = $derived.by(() => {
    if (!mine) return m.drawn_gate_see();
    if (shut) return m.drawn_portals_back();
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
        {#if shut}<b>{shut.say}{#if shut.offer?.how}{' '}{shut.offer.how}.{/if}</b>
        {:else if mine}<b>{m.topic_you_are_in({ done: String(mine.completedPractices), total: String(mine.totalPractices) })}.</b>
        {:else if yours.ok && has.open}<b>{m.drawn_gate_open()}</b>
        {:else if yours.ok && has.words}<b>{has.words}.</b>{/if}
      </p>
      {#if way}<a class="dr-btn" href={way}>{press}<span class="hid">, {lead.title}</span></a>{/if}
      {#if rest.length > 0}
        <p class="tp-ur">{m.drawn_topic_also()} {#each rest as portal, i (portal.pageId)}{@const to = hrefOf(portal)}{i > 0 ? ', ' : ''}{#if to}<a href={to}>{portal.title}</a>{:else}{portal.title}{/if}{/each}.</p>
      {/if}
    </div>
    {@render children()}
  </div>
</section>
