<!--
  @component MoneyBox

  A price, written large where it will be read. What is typed stands as it was
  typed until the box is left, so "12." is not taken for "12" under somebody's
  fingers. Every letter reaches the draft, but for a price higher than the draft
  can hold: that is said, and the last one that could be kept is kept.

  @prop label    What the price is for; read out
  @prop value    Pence; 0 while it is empty
  @prop ask      What stands in it while it is empty
  @prop per      What is written after it: once, a month, a year
  @prop fault    What is wrong with it, or ''
  @prop small    Not the main one of its way in
-->
<script lang="ts">
  import { penceOf, poundsIn, TOO_HIGH } from '$lib/portal-maker/price';
  import * as m from '$paraglide/messages';

  interface Props {
    label: string;
    value: number;
    ask: string;
    per: string;
    fault: string;
    small?: boolean;
    onwrite: (pence: number) => void;
  }
  const { label, value, ask, per, fault, small = false, onwrite }: Props = $props();

  const id = $props.id();
  let typed = $state<string | null>(null);
  const read = $derived(typed === null ? value : penceOf(typed));
  const high = $derived(read === TOO_HIGH);
  // An undo while the cursor is here is seen too.
  const shown = $derived(typed !== null && (high || read === value) ? typed : poundsIn(value));
  const said = $derived(high ? m.portal_maker_price_high() : fault);

  function oninput(event: Event & { currentTarget: HTMLInputElement }): void {
    typed = event.currentTarget.value;
    const pence = penceOf(typed);
    if (pence !== TOO_HIGH) onwrite(pence);
  }
</script>

<div class="money" data-small={small ? '' : undefined}>
  <label for={id}>{label}</label>
  <span class="money__box" data-wrong={said ? '' : undefined}>
    <span aria-hidden="true">£</span>
    <input
      {id}
      type="text"
      inputmode="decimal"
      autocomplete="off"
      placeholder={ask}
      value={shown}
      aria-invalid={said ? true : undefined}
      aria-describedby="{id}-said"
      {oninput}
      onblur={() => {
        typed = null;
      }}
    />
  </span>
  <span class="money__per">{per}</span>
  <p id="{id}-said" role="status">{said}</p>
</div>

<style>
  .money {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-1) var(--space-2);
    font-size: var(--text-2xl);
    color: var(--color-text);
  }

  .money[data-small] {
    font-size: var(--text-lg);
  }

  label {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .money__box {
    display: inline-flex;
    align-items: baseline;
    border-bottom: var(--border-width-thick) solid var(--color-text);
  }

  .money__box[data-wrong] {
    border-bottom-style: dashed;
    border-color: var(--color-warning);
  }

  .money__box:focus-within {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-1);
  }

  input {
    width: 7ch;
    min-height: var(--space-11);
    padding: 0;
    border: 0;
    border-radius: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-weight: var(--font-semibold);
    font-variant-numeric: tabular-nums;
  }

  /* The ring is round the whole of it, the pound sign and all. */
  input:focus-visible {
    outline: 0;
    box-shadow: none;
  }

  p {
    flex-basis: 100%;
    margin: 0;
    font-size: var(--text-sm);
  }

  p:empty {
    display: none;
  }
</style>
