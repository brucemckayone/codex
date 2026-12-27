<!--
  @component Why joining did not go on, in the app's own words for it, and the
  one way on that can help. It stands under the price of the plan it is of,
  whichever button was pressed, and can be put away.
-->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import type { Till } from './props';

  const { checkout }: { checkout: Till['checkout'] } = $props();
</script>

{#each checkout.refusal ? [checkout.refusal] : [] as refusal (refusal)}
  <div class="pn-no" role="alert" tabindex="-1" id="pn-refused" data-testid="checkout-refusal">
    {#if refusal.failed}<p><b>{m.common_error()}</b></p>{/if}
    <p>{refusal.message}</p>
    {#if checkout.needsHelp}<p>{m.drawn_plans_again()}</p>{/if}
    <div class="pn-no__a">
      {#if checkout.retryable}
        <button type="button" class="pn-btn" onclick={checkout.retry}>{m.drawn_try_again()}</button>
      {:else if refusal.manage}
        <a class="pn-btn" href="/membership">{m.drawn_plans_look_after()}</a>
      {/if}
      <button type="button" class="pn-link" onclick={checkout.dismiss}><span class="ink-under">{m.drawn_plans_put_away()}</span></button>
    </div>
  </div>
{/each}
