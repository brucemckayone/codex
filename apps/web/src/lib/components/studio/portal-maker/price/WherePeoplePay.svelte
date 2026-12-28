<!--
  @component WherePeoplePay

  What is said over all the ways to pay together: which one is recommended, and
  a line beside the price. It is only there while there is a way to pay.

  @prop maker  The portal being worked on
-->
<script lang="ts">
  import { LIMIT } from '$lib/portal-maker/limits';
  import type { Maker } from '$lib/portal-maker/maker.svelte';
  import { oursOf, wayOf } from '$lib/portal-maker/pay-words';
  import * as m from '$paraglide/messages';
  import WordBox from '../WordBox.svelte';

  interface Props {
    maker: Maker;
  }
  const { maker }: Props = $props();

  const id = $props.id();
  const doc = $derived(maker.desk.doc);
  const ways = $derived(
    oursOf(maker.shown.input).map((path) => ({
      ...path,
      name: wayOf(doc, path.id).name || path.name,
    }))
  );
  /** One that isn't sold now is remembered, and recommends nothing. */
  const best = $derived(ways.some((way) => way.id === doc.payWords.best) ? doc.payWords.best : null);
  const choose = (next: string | null) =>
    maker.desk.edit((d) => {
      d.payWords.best = next;
    });
</script>

{#if ways.length}
  <section aria-labelledby={id}>
    <h2 {id}>{m.portal_maker_pay_where()}</h2>
    {#if ways.length > 1}
      <fieldset>
        <legend>{m.portal_maker_pay_best()}</legend>
        <label>
          <input type="radio" name="{id}-best" checked={!best} onchange={() => choose(null)} />
          {m.portal_maker_pay_best_ours({ name: ways.find((way) => way.best)?.name ?? '' })}
        </label>
        {#each ways as way (way.id)}
          <label>
            <input
              type="radio"
              name="{id}-best"
              checked={best === way.id}
              onchange={() => choose(way.id)}
            />
            <span>{way.name} <small>{way.priceLabel} {way.cadenceLabel}</small></span>
          </label>
        {/each}
      </fieldset>
    {/if}
    <WordBox
      label={m.portal_maker_pay_note()}
      ask={m.portal_maker_pay_note_ask()}
      limit={LIMIT.payNote}
      value={doc.payWords.note}
      onwrite={(note) =>
        maker.desk.edit((d) => {
          d.payWords.note = note;
        }, 'pay.note')}
    />
  </section>
{/if}

<style>
  section {
    display: grid;
    gap: var(--space-4);
    padding-block: var(--space-6);
    border-top: var(--border-width) var(--border-style) var(--color-border);
  }

  /* With their parent: the brand has a rule for headings as strong as `h2` alone. */
  section h2 {
    margin: 0;
    font-size: var(--text-lg);
    color: var(--color-text);
  }

  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0;
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-text);
  }

  label {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--space-11);
    color: var(--color-text);
    cursor: pointer;
  }

  label small {
    font-size: inherit;
    color: var(--color-text-secondary);
  }

  input {
    flex: none;
    width: var(--space-4);
    height: var(--space-4);
    margin: 0;
    accent-color: var(--color-interactive);
  }

  input:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }
</style>
