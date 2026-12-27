<!--
  @component Lines

  Big words, broken twice by the server (`letters.ts`): for a wide window and
  for a phone's. The words are here once; a break that belongs to one of the
  two is `.on-wide` or `.on-tall`, and the page's stylesheet hides the other.
  It sizes them from how wide the widest line is (--em-wide, --em-tall) and how
  many there are (--n-wide, --n-tall).

  @prop {Lines} set
  @prop {boolean} [last] - The last word is an element of its own, `.own`
  @prop {string} [word] - Which of the creator's own words these are, for the maker
-->
<script lang="ts">
  import type { Lines } from './letters';

  interface Props {
    set: Lines;
    last?: boolean;
    word?: string;
  }

  const { set, last = false, word }: Props = $props();
  const { words, wide, tall } = $derived(set);
</script>

<span
  class="t"
  data-word={word}
  style:--em-wide={wide.em.toFixed(3)}
  style:--n-wide={wide.ends.length}
  style:--em-tall={tall.em.toFixed(3)}
  style:--n-tall={tall.ends.length}
>
  {#each words as one, i (i)}
    {@const [w, t] = [wide.ends.includes(i), tall.ends.includes(i)]}
    {#if i}{' '}{#if w || t}<br class={[!t && 'on-wide', !w && 'on-tall']} />{/if}{/if}{#if last && i === words.length - 1}<span class="own">{one}</span>{:else}{one}{/if}
  {/each}
</span>
