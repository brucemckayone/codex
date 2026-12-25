<!-- @component The same in one line, for a list (`<ul class="list">`). Opens the piece; on a phone, as a sheet first. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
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
    sizes?: string;
    menu?: Snippet;
  }

  const { id, title, href, image, kind, say, how = null, at = null, sizes = '6rem', menu }: Props = $props();
</script>

<li class="it" data-id={id}>
  <a class="it__a" {href} data-peek>
    <Photo class="it__p" src={image} {kind} {sizes} />
    <span class="it__w">
      <b class="it__t">{title}</b>
      <span class="it__m">{say}{#if how}. {how}{/if}</span>
      {#if at !== null}<Line {at} />{/if}
    </span>
  </a>
  {@render menu?.()}
</li>
