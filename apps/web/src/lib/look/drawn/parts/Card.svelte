<!--
  @component One card: a picture, a title, what it is, and how it is had.

  Pressing it opens the piece. With `carry` it is one of the things they are
  part way through: pressing it plays it where they are, from their place (a
  read opens). On a phone a card that opens a piece raises it as a sheet first
  (`data-peek`, PiecePeekHost).

  `menu` is drawn at its corner: with a mouse it shows on the card you point
  at, on Carry on always.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { PlayablePiece } from '$lib/components/player/global-player.svelte';
  import * as m from '$paraglide/messages';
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
</script>

{#snippet inside()}
  <Photo class="cd__p" src={image} {kind} {sizes} {eager} />
  {#if at !== null}<Line {at} />{/if}
  <svelte:element this={`h${level}`} class="cd__t">{title}</svelte:element>
  {#if carry}
    <span class="cd__go">
      <Icon name={reads ? 'read' : here.playing ? 'pause' : 'play'} />
      {#if here.playing}{m.drawn_playing()}{/if}
      {carry.left}
    </span>
  {:else}
    <span class="cd__m">
      {#if finished}<Icon name="check" /><span class="hid">{m.drawn_finished()}</span>{/if}
      {what}
    </span>
    {#if how}<span class="cd__how">{how}</span>{/if}
  {/if}
{/snippet}

<article
  class="cd cd--{shape}"
  class:cd--go={!!carry}
  class:cd--at={at !== null}
  data-id={id}
  data-live={here.live ? '' : undefined}
>
  {#if here.id}
    <!-- A button, not a link: it plays here, and never goes where a link would say. -->
    <button class="cd__a" type="button" data-play-id={here.id} aria-label={name} onclick={(event) => here.press(event)}>
      {@render inside()}
    </button>
  {:else}
    <a class="cd__a" {href} data-peek={carry ? undefined : ''} aria-label={name}>{@render inside()}</a>
  {/if}
  {@render menu?.()}
</article>
