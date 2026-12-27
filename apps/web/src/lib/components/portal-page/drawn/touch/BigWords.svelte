<!--
  @component BigWords

  A name, or what someone does here, as wide as the page. In rows worked out
  here (`words.ts`), so nothing moves when the page starts, and in both inks
  (see `TwoInk`). `--em-d` and `--em-p` are how wide its widest row and its
  widest word are, in letters' own heights: the page measures them again once
  its letters have arrived. A name with a letter that hangs over the next line
  has its lines further apart: `.hangs`, and on a phone, where each word can be
  a line, `.hangs-tall`.

  @prop {string} id - What it is called: headings point at it
  @prop {string} text
  @prop {'h1' | 'h2' | 'p'} [tag] - The element that is read out
  @prop {boolean} [sentence] - A sentence, not a name: it breaks where it breathes
  @prop {boolean} [alone] - A short name may stand on one row
  @prop {string} [word] - Which of the creator's own words these are, for the maker
-->
<script lang="ts">
  import { hangs, letterWidth } from '../letters';
  import { fitOf, lengthOf, nameRows, sentenceRows } from './words';

  interface Props {
    id: string;
    text: string;
    tag?: 'h1' | 'h2' | 'p';
    sentence?: boolean;
    alone?: boolean;
    word?: string;
    track: number;
  }

  const { id, text, tag = 'h2', sentence = false, alone = false, word, track }: Props = $props();

  const rows = $derived(sentence ? sentenceRows(text) : nameRows(text, alone));
  const fit = $derived(fitOf(rows, (words) => letterWidth(words, track)));
</script>

{#snippet inRows()}
  {#each rows as row, i (i)}{#if i}{' '}{/if}<span class="rw"
      >{#each row as word, k (k)}{#if k}{' '}{/if}<span class="wd">{word}</span>{/each}</span
    >{/each}
{/snippet}

<div
  class={['two', 'big', sentence && 'say', sentence && lengthOf(text)]}
  class:many={rows.flat().length > 4}
  class:hangs={!sentence && hangs(rows.map((row) => row.join(' ')))}
  class:hangs-tall={!sentence && hangs(rows.flat())}
  style:--em-d={fit.wide.toFixed(3)}
  style:--em-p={fit.phone.toFixed(3)}
  style:--r={rows.length}
>
  <svelte:element this={tag} class="o" {id} data-word={word}>{@render inRows()}</svelte:element>
  <div class="i" aria-hidden="true">{@render inRows()}</div>
</div>
