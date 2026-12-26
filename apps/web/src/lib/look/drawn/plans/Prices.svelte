<!-- @component By the month or by the year: two words that are pressed. The keyboard's arrows go between them, as between any two of a kind. -->
<script lang="ts">
  import type { BillingInterval } from '$lib/pricing/offer';
  import * as m from '$paraglide/messages';

  const { by, onby }: { by: BillingInterval; onby: (by: BillingInterval) => void } = $props();
  const uid = $props.id();
  const WAYS = [
    ['month', m.drawn_mb_offer_a_month],
    ['year', m.drawn_mb_offer_a_year],
  ] as const;
</script>

<fieldset class="pn-by">
  <legend class="hid">{m.drawn_mb_offer_by()}</legend>
  {#each WAYS as [way, words] (way)}
    <label>
      <input type="radio" name="{uid}-by" value={way} checked={by === way} onchange={() => onby(way)} />
      <span class="ink-under">{words()}</span>
    </label>
  {/each}
</fieldset>
