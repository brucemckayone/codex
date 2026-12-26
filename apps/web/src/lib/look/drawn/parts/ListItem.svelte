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
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import * as m from '$paraglide/messages';
  import type { Kind } from '../say';
  import Icon from './Icon.svelte';
  import Line from './Line.svelte';
  import Photo from './Photo.svelte';

  interface Props {
    id: string;
    title: string;
    href: string;
    image: string | null;
    /** What it is about, in a sentence. Null while that is read: its place is kept. Without one there is no gap. */
    about?: string | null;
    kind: Kind;
    /** Everything said under the title, already in order. */
    say: string;
    how?: string | null;
    at?: number | null;
    /** Finished: a tick before what is said. */
    done?: boolean;
    /** The heading its title is. */
    level?: 2 | 3 | 4;
    sizes?: string;
    /** It is in the first view. */
    eager?: boolean;
    /** A shape of the page's own, beside the line's. */
    class?: string;
    menu?: Snippet;
  }

  const {
    id,
    title,
    href,
    image,
    about,
    kind,
    say,
    how = null,
    at = null,
    done = false,
    level = 3,
    sizes = '6rem',
    eager = false,
    class: className = '',
    menu,
  }: Props = $props();

  const uid = $props.id();
  /** As long as most of them are: one line, where there is room for a line. */
  const ABOUT = 52;
</script>

<li class={['it', className]} data-id={id}>
  <div class="it__a">
    <Photo class="it__p" src={image} {kind} {sizes} {eager} travels="picture:piece/{id}" />
    <div class="it__w">
      <svelte:element this={`h${level}`} class="it__t">
        <a class="it__l" {href} data-travels="words:piece/{id}" data-peek aria-describedby="{uid}-m">{title}</a>
      </svelte:element>
      {#if about === null}
        <p class="it__s" aria-hidden="true"><Skeleton words={ABOUT} /></p>
      {:else if about}
        <p class="it__s">{about}</p>
      {/if}
      <span class="it__m" id="{uid}-m">{#if done}<Icon name="check" /><span class="hid">{m.drawn_finished()}</span>{/if}{say}{#if how}. {how}{/if}</span>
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
