<!--
  @component The same in one line, for a list (`<ul class="list">`). Opens the
  piece; on a phone, as a sheet first (`data-peek`, PiecePeekHost), which takes
  its title from the link.

  Pressed as the card is (`Card.svelte`): the link is in the heading and is
  stretched over the picture and the words, so what stands under the title is
  read, and is told to whoever lands on the title. The menu is beside it.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import * as m from '$paraglide/messages';
  import type { Kind } from '../say';
  import Line from './Line.svelte';
  import Photo from './Photo.svelte';

  interface Props {
    id: string;
    title: string;
    href: string;
    image: string | null;
    kind: Kind;
    /** Everything said under the title, already in order. */
    say: string;
    how?: string | null;
    at?: number | null;
    /** The heading its title is. */
    level?: 2 | 3 | 4;
    sizes?: string;
    menu?: Snippet;
  }

  const { id, title, href, image, kind, say, how = null, at = null, level = 3, sizes = '6rem', menu }: Props = $props();

  const uid = $props.id();
</script>

<li class="it" data-id={id}>
  <div class="it__a">
    <Photo class="it__p" src={image} {kind} {sizes} travels="picture:piece/{id}" />
    <div class="it__w">
      <svelte:element this={`h${level}`} class="it__t">
        <a class="it__l" {href} data-travels="words:piece/{id}" data-peek aria-describedby="{uid}-m">{title}</a>
      </svelte:element>
      <span class="it__m" id="{uid}-m">{say}{#if how}. {how}{/if}</span>
      {#if at !== null}
        <span
          class="it__at"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(at * 100)}
          aria-label={m.card_progress_label({ title })}
        >
          <Line {at} />
        </span>
      {/if}
    </div>
  </div>
  {@render menu?.()}
</li>
