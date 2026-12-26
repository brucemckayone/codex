<!-- @component The questions, each with its answer in full: the space's own, or ours. -->
<script lang="ts">
  import type { PricingFaqItem } from '@codex/validation';
  import * as m from '$paraglide/messages';

  const { questions }: { questions: readonly PricingFaqItem[] } = $props();
  const uid = $props.id();
</script>

<section class="pn-ask dr-wrap" aria-labelledby="{uid}-h">
  <h2 id="{uid}-h">{m.drawn_plans_ask()}</h2>
  <dl>
    {#each questions as one (one.id)}
      <div><dt>{one.question}</dt><dd>{one.answer}</dd></div>
    {/each}
  </dl>
</section>
