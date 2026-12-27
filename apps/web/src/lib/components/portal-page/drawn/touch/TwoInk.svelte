<!--
  @component TwoInk

  Words that cross from the wall into the light, or back. They are written
  twice in the same place: once in the colour that reads on the wall, once in
  the colour that reads on the paper. The page cuts the two along the wall's
  edge (`shape.ts`, `trail`), so they never cover each other. The second is
  for the eye only.

  @prop {string} [text]
  @prop {string} [word] - Which of the creator's own words these are, for the maker
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    text?: string;
    word?: string;
    children?: Snippet;
  }

  const { text, word, children }: Props = $props();
</script>

<span class="two"
  ><span class="o" data-word={word}>{#if children}{@render children()}{:else}{text}{/if}</span
  ><span class="i" aria-hidden="true"
    >{#if children}{@render children()}{:else}{text}{/if}</span
  ></span
>
