<!--
  @component One card: a picture, a title, what it is, and how it is had.

  Pressing it opens the piece. With `carry` it is one of the things they are
  part way through: pressing it plays it where they are, from their place (a
  read opens). On a phone a card that opens a piece raises it as a sheet first
  (`data-peek`, PiecePeekHost).

  The link (or the button) is in the heading and is stretched over the whole
  card (`card.css`), so a press anywhere is one press, and what stands under
  the title is still read: what it is, how far they are, what is left, that it
  is held. It is told to whoever lands on the title too (`aria-describedby`).

  `menu` is drawn at its corner, over the link, as a button of its own: with a
  mouse it shows on the card you point at, on Carry on always.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { PlayablePiece } from '$lib/components/player/global-player.svelte';
  import * as m from '$paraglide/messages';
  import { readOn } from '../piece/read-on';
  import type { Kind } from '../say';
  import Icon from './Icon.svelte';
  import Line from './Line.svelte';
  import Photo from './Photo.svelte';
  import { playsHere } from './playing.svelte';

  interface Props {
    id: string;
    title: string;
    href: string;
    image: string | null;
    kind: Kind;
    /** What it is ("Film, 20 min"), and how it is had when it is not open. */
    what: string;
    how?: string | null;
    /** How far they are in it, 0 to 1. */
    at?: number | null;
    finished?: boolean;
    /** Carry on: what is left, and what the player needs to play it here. */
    carry?: { left: string; plays: PlayablePiece | null } | null;
    shape?: 'wide' | 'square' | 'tall';
    sizes?: string;
    eager?: boolean;
    level?: 2 | 3 | 4;
    menu?: Snippet;
  }

  const {
    id,
    title,
    href,
    image,
    kind,
    what,
    how = null,
    at = null,
    finished = false,
    carry = null,
    shape = 'wide',
    sizes = '(max-width: 43.75rem) 74vw, 17rem',
    eager = false,
    level = 3,
    menu,
  }: Props = $props();

  const uid = $props.id();
  const here = playsHere(() => carry?.plays ?? null);
  const reads = $derived(kind === 'written' || kind === 'article');
  const name = $derived(
    !carry
      ? undefined
      : reads
        ? m.drawn_carry_read({ title })
        : here.id
          ? here.playing
            ? m.drawn_carry_pause({ title })
            : m.drawn_carry_play({ title })
          : undefined
  );
  /** A read to be carried on opens at their place; one opened in a tab of its own begins at its top. */
  function pressRead(event: MouseEvent) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    readOn(id, at ?? 0);
  }
  /** What is said under the title. */
  const said = $derived(how && !carry ? `${uid}-m ${uid}-h` : `${uid}-m`);
</script>

<article
  class="cd cd--{shape}"
  class:cd--go={!!carry}
  class:cd--at={at !== null}
  data-id={id}
  data-live={here.live ? '' : undefined}
>
  <Photo class="cd__p" src={image} {kind} {sizes} {eager} travels="picture:piece/{id}" />
  {#if at !== null}
    <span
      class="cd__at"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(at * 100)}
      aria-label={m.card_progress_label({ title })}
    >
      <Line {at} />
    </span>
  {/if}
  <svelte:element this={`h${level}`} class="cd__t">
    {#if here.id}
      <!-- A button, not a link: it plays here, and never goes where a link would say. -->
      <button class="cd__a" type="button" data-play-id={here.id} aria-label={name} aria-describedby={said} onclick={(event) => here.press(event)}>{title}</button>
    {:else}
      <a class="cd__a" {href} data-travels="words:piece/{id}" data-peek={carry ? undefined : ''} aria-label={name} aria-describedby={said} onclick={carry && reads ? pressRead : undefined}>{title}</a>
    {/if}
  </svelte:element>
  {#if carry}
    <span class="cd__go" id="{uid}-m">
      <Icon name={reads ? 'read' : here.playing ? 'pause' : 'play'} />
      {#if here.playing}{m.drawn_playing()}{/if}
      {carry.left}
    </span>
  {:else}
    <span class="cd__m" id="{uid}-m">
      {#if finished}<Icon name="check" /><span class="hid">{m.drawn_finished()}</span>{/if}
      {what}
    </span>
    {#if how}<span class="cd__how" id="{uid}-h">{how}</span>{/if}
  {/if}
  {@render menu?.()}
</article>
