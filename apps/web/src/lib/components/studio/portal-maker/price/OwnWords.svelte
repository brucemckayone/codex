<!--
  @component OwnWords

  What a creator says of one way to pay, where people pay. Folded, for few need
  it: left empty, ours stands there, and each box shows what that is.

  @prop maker  The portal being worked on
  @prop id     The way, by the checkout's own id
  @prop title  What it is a word for, where there are two beside each other
-->
<script lang="ts">
  import { TODAY_PAGE } from '@codex/validation/pure';
  import { LIMIT, ROWS } from '$lib/portal-maker/limits';
  import type { Maker } from '$lib/portal-maker/maker.svelte';
  import { oursOf, type PayWay, wayOf, writeWay } from '$lib/portal-maker/pay-words';
  import * as m from '$paraglide/messages';
  import WordRows from '../page/WordRows.svelte';
  import WordBox from '../WordBox.svelte';

  interface Props {
    maker: Maker;
    id: string;
    title?: string;
  }
  const { maker, id, title = m.portal_maker_pay_own() }: Props = $props();

  const label = $props.id();
  const words = $derived(wayOf(maker.desk.doc, id));
  const ours = $derived(oursOf(maker.shown.input).find((path) => path.id === id));
  const write = (change: Partial<PayWay>, box?: string) =>
    maker.desk.edit((doc) => writeWay(doc, id, change), box && `pay.${id}.${box}`);
</script>

<details>
  <summary>{title}{#if words.name}<small>{words.name}</small>{/if}</summary>
  <div class="own">
  <p>
    {maker.shown.page === TODAY_PAGE ? m.portal_maker_pay_own_help() : m.portal_maker_pay_own_help_named()}
  </p>
  <WordBox
    label={m.portal_maker_pay_name()}
    ask={ours?.name}
    limit={LIMIT.payName}
    value={words.name}
    onwrite={(name) => write({ name }, 'name')}
  />
  <WordBox
    label={m.portal_maker_pay_line()}
    ask={ours?.blurb}
    limit={LIMIT.payLine}
    value={words.line}
    onwrite={(line) => write({ line }, 'line')}
  />
  <div role="group" aria-labelledby={label}>
    <p class="label" id={label}>{m.portal_maker_pay_points()}</p>
    {#if !words.points.length && ours?.bullets.length}
      <p>{m.portal_maker_pay_points_ours({ points: ours.bullets.join(', ') })}</p>
    {/if}
    <WordRows
      rows={words.points.map((text) => ({ text }))}
      fields={[{ key: 'text', label: m.portal_maker_pay_points(), limit: LIMIT.payPoint }]}
      most={ROWS.payPoints}
      nameFor={(n) => m.portal_maker_page_line_n({ n })}
      add={m.portal_maker_page_line_add()}
      onwrite={(rows, typing) =>
        write({ points: rows.map(({ text }) => text) }, typing && `points.${typing}`)}
    />
  </div>
  </div>
</details>

<style>
  /* Of its own: a grid on `details` doesn’t reach what is folded in it. */
  .own {
    display: grid;
    gap: var(--space-4);
    padding-block: var(--space-1) var(--space-3);
  }

  summary {
    min-height: var(--space-11);
    align-content: center;
    font-size: var(--text-sm);
    color: var(--color-text);
    cursor: pointer;
  }

  summary:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  small {
    margin-inline-start: var(--space-3);
    font-size: inherit;
    color: var(--color-text-secondary);
  }

  p {
    margin: 0;
    max-width: 62ch;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .label {
    margin-bottom: var(--space-1);
    font-weight: var(--font-medium);
    color: var(--color-text);
  }
</style>
