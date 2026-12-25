<!--
  @component A portal of theirs as one line: its rings, the sign for what is
  theirs with how far they are, what is next, and one way on. The finished
  ones are these, and all of theirs are when something is asked for.

  Where its stages were not read there is one ring, inked as far as they are.
-->
<script lang="ts">
  import { hasPlayerHost } from '$lib/components/player/global-player.svelte';
  import { startPracticeHref, startPracticeInTap } from '$lib/portals/inside/start';
  import * as m from '$paraglide/messages';
  import PortalRings from '../parts/PortalRings.svelte';
  import Rings from '../parts/Rings.svelte';
  import Yours from '../parts/Yours.svelte';
  import { holdsWords } from '../say';
  import type { Mine } from './choose';

  interface Props {
    card: Mine;
    /** Its inside. */
    href: string;
    /** How far they are in the next practice, 0 to 1. */
    at?: number;
    level?: 3 | 4;
    /** It is closed to them now: where to go, how it is had (null: not to be said), and whether a payment being looked into holds it. */
    back?: { href: string; how: string | null; held?: boolean } | null;
  }

  const { card, href, at = 0, level = 3, back = null }: Props = $props();
  // Read while the line is made: the player's host is a context.
  const hosted = hasPlayerHost();

  const WIDTH = 128;
  const path = $derived(back ? null : card.path);
  const next = $derived(path?.next ?? null);
  const to = $derived(back?.href ?? href);

  const far = $derived.by(() => {
    if (card.status === 'completed') return next ? m.drawn_inside_more_now() : m.for_you_portal_finished();
    const { completedPractices: done, totalPractices: total } = card;
    if (done > 0) return m.for_you_portal_practices({ done: String(done), total: String(total) });
    if (total === 0) return m.drawn_stage_empty();
    const holds = holdsWords(total, card.stageCount);
    return at > 0 || card.status === 'in-progress'
      ? m.drawn_portals_begun({ holds })
      : m.drawn_portals_not_begun({ holds });
  });
  const verb = $derived.by(() => {
    if (back) return back.held ? m.drawn_pick_page() : m.drawn_portals_back();
    if (!next) return path || card.status === 'completed' ? m.drawn_portal_back_in() : m.drawn_portal_open();
    if (at > 0) return m.drawn_portal_carry();
    return next.contentType === 'written' ? m.for_you_path_start_reading() : m.for_you_path_start();
  });
</script>

{#snippet of()}<span class="hid">{m.drawn_portal_of({ title: card.title })}</span>{/snippet}

<div class="pp-i">
  <a class="ps-r" href={to} tabindex="-1" aria-hidden="true" data-travels="drawing:portal/{card.courseId}">
    {#if path && path.total > 0}
      <PortalRings {path} width={WIDTH} {at} />
    {:else}
      <Rings stages={[{ name: '', done: card.completedPractices, total: Math.max(1, card.totalPractices) }]} width={WIDTH} names={false} whole={card.status === 'completed'} />
    {/if}
  </a>
  <div>
    <svelte:element this={`h${level}`} data-travels="words:portal/{card.courseId}"><a href={to}>{card.title}</a></svelte:element>
    <p class="pp-my"><Yours /><span>{far}</span></p>
    {#if back}
      <p class="pp-nx">{back.held ? m.drawn_held() : m.drawn_portals_closed_short()}{#if back.how}. {back.how}{/if}.</p>
    {:else if next}
      <p class="pp-nx">{m.portals_page_next({ title: next.title })}</p>
    {/if}
    {#if next}
      <a class="pp-go ink-under" href={startPracticeHref(card, next)} onclick={(event) => startPracticeInTap(event, card, next, hosted)}>{verb}{@render of()}</a>
    {:else}
      <a class="pp-go ink-under" href={to}>{verb}{@render of()}</a>
    {/if}
  </div>
</div>
