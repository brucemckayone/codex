<!--
  @component One piece of theirs in a line of the Library. The bones are those
  of every line in the look (`../parts/ListItem.svelte`); this one can play
  where it stands, says when it is finished, and has more than one tool.

  With `plays`, pressing it plays it from their place, and pressing it again
  pauses. Without, it opens the piece; on a phone as a sheet first (`data-peek`).
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { PlayablePiece } from '$lib/components/player/global-player.svelte';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import Line from '../parts/Line.svelte';
  import Photo from '../parts/Photo.svelte';
  import { playsHere } from '../parts/playing.svelte';
  import type { Kind } from '../say';
  import type { Said } from './shelf';

  interface Props {
    id: string;
    title: string;
    href: string;
    image: string | null;
    kind: Kind;
    said: Said;
    /** How it is had, when it is not open to them. */
    how?: string | null;
    plays?: PlayablePiece | null;
    level?: 3 | 4;
    /** Pointed at, or in the keyboard's hands: its ring in the tree is inked. */
    onnear?: (near: boolean) => void;
    tools?: Snippet;
  }

  const { id, title, href, image, kind, said, how = null, plays = null, level = 3, onnear, tools }: Props = $props();

  const uid = $props.id();
  const here = playsHere(() => plays);
</script>

<li
  class="it"
  data-id={id}
  data-live={here.live ? '' : undefined}
  onpointerenter={() => onnear?.(true)}
  onpointerleave={() => onnear?.(false)}
  onfocusin={() => onnear?.(true)}
  onfocusout={() => onnear?.(false)}
>
  <div class="it__a">
    <Photo class="it__p" src={image} {kind} sizes="(max-width: 43.75rem) 5.4rem, 6rem" travels="picture:piece/{id}" />
    <div class="it__w">
      <svelte:element this={`h${level}`} class="it__t">
        {#if here.id}
          <!-- A button, not a link: it plays here, and never goes where a link would say. -->
          <button
            class="it__l"
            type="button"
            data-play-id={here.id}
            data-travels="words:piece/{id}"
            aria-label={here.playing ? m.drawn_carry_pause({ title }) : m.drawn_carry_play({ title })}
            aria-describedby="{uid}-m"
            onclick={(event) => here.press(event)}
          >{title}</button>
        {:else}
          <a class="it__l" {href} data-travels="words:piece/{id}" data-peek aria-describedby="{uid}-m">{title}</a>
        {/if}
      </svelte:element>
      <span class="it__m" id="{uid}-m">
        {#if said.done}<Icon name="check" /><span class="hid">{m.drawn_finished()}</span>{/if}<!--
     -->{#if here.playing}<b>{m.drawn_playing()}</b>{' '}{/if}<!--
     -->{said.say}{#if how}. {how}{/if}
      </span>
      {#if said.at !== null}
        <span
          class="it__at"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(said.at * 100)}
          aria-label={m.card_progress_label({ title })}
        >
          <Line at={said.at} />
        </span>
      {/if}
    </div>
  </div>
  {@render tools?.()}
</li>
