<!--
  @component The end: someone standing in all of it, a few last lines, and
  Begin, whose letters the roots grow into. Real words in a real link: the
  drawing lies over them. Then the same foot every public page has, drawn
  here because the roots go on to each of its ways.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { reducedMotion } from '$lib/motion/view-transition';
  import * as m from '$paraglide/messages';
  import End from '../visit/End.svelte';
  import Join from '../visit/Join.svelte';
  import type { JoinProps } from './props';

  interface Props {
    last: { text: string; by: string | null }[];
    says: string;
    join: JoinProps;
    membership: boolean;
  }

  const { last, says, join, membership }: Props = $props();

  // The last lines come one at a time, once they are looked at. Only with a
  // script to bring them: without one they are simply there.
  let lines: HTMLElement | undefined = $state();
  let waits = $state(false);
  onMount(() => {
    if (!lines || reducedMotion()) return;
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        seen.disconnect();
        waits = false;
      },
      { threshold: 0.4 }
    );
    waits = true;
    seen.observe(lines);
    return () => seen.disconnect();
  });
  const after = (i: number) => (waits ? undefined : `${i * 1.5 + 0.2}s`);
</script>

<section class="fp-end" aria-labelledby="fp-end">
  <div class="fp-end__w">
    <h2 id="fp-end">{m.drawn_front_made_head()}</h2>
    <div class="fp-lines" bind:this={lines} data-wait={waits ? '' : undefined}>
      {#each last as { text, by }, i (i)}
        <p style:transition-delay={after(i)}>{by ? `“${text}”` : text}</p>
        {#if by}<p class="fp-lines__by" style:transition-delay={after(i)}>{by}</p>{/if}
      {/each}
    </div>
  </div>
  <div class="fp-figure" aria-hidden="true"></div>
</section>
<section class="fp-begin" aria-label={m.drawn_front_begin()}>
  <Join {...join} class="fp-begin__b"><span>{m.drawn_front_begin()}</span><b>{join.words}</b></Join>
  <p class="fp-begin__c">{says}</p>
</section>
<div class="fp-foot"><End {membership} signedIn={join.signedIn} /></div>
