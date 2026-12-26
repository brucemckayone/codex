<!--
  @component The questions, each with its answer in full: the space's own; ours
  where it wrote none; and no such part where they were not read, for ours might
  say the opposite of what the space promises. Until it is known which, nothing
  of ours is said.
-->
<script lang="ts">
  import type { PricingFaqItem } from '@codex/validation';
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { questionsToShow } from '$lib/pricing/questions';
  import * as m from '$paraglide/messages';

  /** What the space answered (`theirQuestions`), or that it has not yet. */
  const { theirs }: { theirs: PricingFaqItem[] | null | typeof PENDING } = $props();
  const uid = $props.id();
  /** As many as ours are: most spaces write none. */
  const BONES = [0, 1, 2, 3, 4, 5];
</script>

<Awaits value={theirs}>
  {#snippet waiting()}
    <div class="pn-ask dr-wrap" aria-hidden="true">
      <h2><Skeleton words={14} /></h2>
      <dl>
        {#each BONES as i (i)}
          <div><dt><Skeleton words={26} order={i} /></dt><dd><Skeleton words={150} order={i} /></dd></div>
        {/each}
      </dl>
    </div>
  {/snippet}
  {#snippet children(own)}
    {@const questions = questionsToShow(own)}
    {#if questions.length > 0}
      <section class="pn-ask dr-wrap" aria-labelledby="{uid}-h">
        <h2 id="{uid}-h">{m.drawn_plans_ask()}</h2>
        <dl>
          {#each questions as one (one.id)}
            <div><dt>{one.question}</dt><dd>{one.answer}</dd></div>
          {/each}
        </dl>
      </section>
    {/if}
  {/snippet}
</Awaits>
