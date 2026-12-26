<!--
  @component A titled row of cards. `cols` across on a computer; what does not
  fit goes sideways, with arrows. On a phone it always goes sideways, with the
  next one showing. Every card in a row is the same size.

  Up next is named after the row (`data-queue`): its heading stands outside
  the list, and the first heading in it is a card's.
-->
<script lang="ts" generics="T">
  import { type Snippet, untrack } from 'svelte';
  import { reducedMotion } from '$lib/motion/view-transition';
  import * as m from '$paraglide/messages';
  import Icon from './Icon.svelte';

  interface Props {
    title: string;
    items: readonly T[];
    key: (item: T) => string;
    card: Snippet<[T, number]>;
    /** After the last card ("And 8 more"). */
    after?: Snippet;
    count?: string | null;
    link?: { href: string; label: string } | null;
    lead?: string | null;
    cols?: number;
    level?: 2 | 3;
    id?: string;
    class?: string;
    /** What Up next says it came from, where that is not its title. */
    queue?: string;
  }

  const {
    title,
    items,
    key,
    card,
    after,
    count = null,
    link = null,
    lead = null,
    cols = 4,
    level = 2,
    id,
    class: className = '',
    queue,
  }: Props = $props();

  const uid = $props.id();
  const long = $derived(items.length + (after ? 1 : 0) > cols);

  let track = $state<HTMLUListElement>();
  let start = $state(true);
  let end = $state(false);

  function look() {
    if (!track) return;
    start = track.scrollLeft < 8;
    end = track.scrollLeft > track.scrollWidth - track.clientWidth - 8;
  }

  // Cards that come in before the ones that stand here: the browser holds on to
  // the card it had snapped to, and a row nobody has moved stood part way along.
  const first = $derived(items.slice(0, 1).map(key).join());
  $effect(() => {
    if (first && track && untrack(() => start)) track.scrollLeft = 0;
  });

  function go(way: -1 | 1) {
    track?.scrollBy({
      left: way * track.clientWidth * 0.98,
      behavior: reducedMotion() ? 'instant' : 'smooth',
    });
  }
</script>

<section class="row {className}" {id} aria-labelledby="{uid}-h">
  <header class="row__h">
    <svelte:element this={`h${level}`} id="{uid}-h">{title}</svelte:element>
    {#if count}<span class="row__n">{count}</span>{/if}
    <span class="row__s"></span>
    {#if long}
      <!-- At an end an arrow is said to be off and is not `disabled`: that
           would drop the focus of whoever pressed it to get there. -->
      <span class="row__b">
        <button type="button" aria-controls="{uid}-r" aria-label={m.drawn_row_back({ title })} aria-disabled={start} onclick={() => start || go(-1)}><Icon name="left" /></button>
        <button type="button" aria-controls="{uid}-r" aria-label={m.drawn_row_on({ title })} aria-disabled={end} onclick={() => end || go(1)}><Icon name="right" /></button>
      </span>
    {/if}
    {#if link}<a class="row__m ink-under" href={link.href}>{link.label}</a>{/if}
    {#if lead}<p>{lead}</p>{/if}
  </header>
  <ul class="row__r" id="{uid}-r" data-queue={queue ?? title} style:--cols={cols} data-long={long ? '' : undefined} bind:this={track} onscroll={look}>
    {#each items as item, i (key(item))}
      <li>{@render card(item, i)}</li>
    {/each}
    {#if after}<li>{@render after()}</li>{/if}
  </ul>
</section>
