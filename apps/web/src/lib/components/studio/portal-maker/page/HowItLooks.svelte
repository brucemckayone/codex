<!--
  @component HowItLooks

  Which page the portal is shown on, and what that page asks about its look. The
  page beside it changes with each press. What is written stays with the portal
  whichever is chosen, and what a page has no place for is said before it is.

  A space with only today's page has nothing to choose: only its questions.

  @prop doc   The portal
  @prop page  The page that draws it now, by its id
  @prop edit  Change the portal
-->
<script lang="ts">
  import type { PortalDoc } from '@codex/shared-types';
  import type { PortalPageCard } from '@codex/validation/pure';
  import { tick } from 'svelte';
  import { answer, cardOf, leftOutBy, misfitOf, offeredWith } from '$lib/portal-maker/page-cards';
  import { looksOf } from '$lib/portal-maker/page-list';
  import { leftOutWords, misfitWords, wordsOf } from '$lib/portal-maker/page-words';
  import * as m from '$paraglide/messages';
  import PageQuestion from './PageQuestion.svelte';

  interface Props {
    doc: PortalDoc;
    page: string;
    edit: (change: (doc: PortalDoc) => void, typing?: string) => void;
  }
  const { doc, page, edit }: Props = $props();

  /** Each page's opening: portal-sales' own pictures of them. */
  const STILLS = import.meta.glob<string>(
    '../../../page-builder/editor/sales-page-stills/*.webp',
    { eager: true, query: '?url', import: 'default' }
  );
  const stillOf = (id: string) =>
    STILLS[`../../../page-builder/editor/sales-page-stills/${id}.webp`];

  const id = $props.id();
  const card = $derived(cardOf(page));
  const offered = $derived(offeredWith(page));
  const asks = $derived(looksOf(card));
  const many = $derived(offered.length > 1);
  /** It chose a page the app can't draw yet. */
  const waits = $derived(many && doc.page !== null && doc.page !== card.id);

  let choosing = $state(false);
  let root: HTMLElement | undefined = $state();
  const notes = (of: PortalPageCard) =>
    [leftOutWords(leftOutBy(of, doc)), misfitWords(misfitOf(of, doc))].filter(Boolean);

  async function choose(on: boolean): Promise<void> {
    choosing = on;
    await tick();
    root?.querySelector<HTMLElement>(on ? 'input:checked' : '[data-choose]')?.focus();
  }
  /** Come to from another step. */
  export function show(): void {
    root?.scrollIntoView({ block: 'center' });
    root?.focus({ preventScroll: true });
  }
</script>

{#if many || asks.length}
  <section class="look" bind:this={root} aria-labelledby={id} tabindex="-1">
    <h2 {id}>{m.portal_maker_page_look()}</h2>
    {#if many}
      <p>{m.portal_maker_page_look_help()}</p>
      {#if choosing}
        <div class="look__all" role="radiogroup" aria-labelledby={id}>
          {#each offered as one (one.id)}
            <label>
              <input
                type="radio"
                name="{id}-page"
                value={one.id}
                checked={one.id === card.id}
                onchange={() =>
                  edit((d) => {
                    d.page = one.id;
                  })}
              />
              <img src={stillOf(one.id)} width="480" height="300" alt="" loading="lazy" />
              <b>{wordsOf(one).name()}</b>
              <span>{wordsOf(one).line()}</span>
              {#each notes(one) as note (note)}<span>{note}</span>{/each}
            </label>
          {/each}
        </div>
        <button type="button" onclick={() => void choose(false)}>
          {m.portal_maker_page_look_done()}
        </button>
      {:else}
        <div class="look__now">
          <img src={stillOf(card.id)} width="480" height="300" alt="" loading="lazy" />
          <div>
            <b>{wordsOf(card).name()}</b>
            <p>{wordsOf(card).line()}</p>
            {#if waits}<p>{m.portal_maker_page_look_soon()}</p>{/if}
            {#each notes(card) as note, i (note)}
              <p>
                {note}
                {#if i === 0 && leftOutBy(card, doc).length}{m.portal_maker_page_keep_it()}{/if}
              </p>
            {/each}
            <button type="button" data-choose onclick={() => void choose(true)}>
              {m.portal_maker_page_look_choose()}
            </button>
          </div>
        </div>
      {/if}
    {/if}
    {#each asks as question (`${card.id}.${question.key}`)}
      <PageQuestion
        {card}
        {question}
        {doc}
        onanswer={(value, typing) =>
          edit(
            (d) => answer(d, card, question.key, value),
            typing ? `${card.id}.${question.key}` : undefined
          )}
      />
    {/each}
  </section>
{/if}

<style>
  .look {
    display: grid;
    gap: var(--space-3);
  }

  .look:focus {
    outline: none;
  }

  /* With its class: the brand has a rule for headings as strong as `h2` alone. */
  .look h2 {
    margin: 0;
    font-family: var(--font-sans);
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
    color: var(--color-text);
  }

  p,
  .look__all span {
    margin: 0;
    color: var(--color-text-secondary);
  }

  b {
    font-weight: var(--font-semibold);
    color: var(--color-text);
  }

  img {
    display: block;
    width: 100%;
    height: auto;
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
  }

  .look__now {
    display: grid;
    grid-template-columns: minmax(0, 14rem) minmax(0, 1fr);
    align-items: start;
    gap: var(--space-4);
  }

  .look__now div {
    display: grid;
    justify-items: start;
    gap: var(--space-1);
  }

  .look__all {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
    gap: var(--space-5) var(--space-4);
  }

  .look__all label {
    position: relative;
    display: grid;
    align-content: start;
    gap: var(--space-1);
    cursor: pointer;
  }

  /* The picture is what is pressed, and what says which is chosen. */
  .look__all input {
    position: absolute;
    opacity: 0;
  }

  .look__all input:checked + img {
    outline: var(--border-width-thick) solid var(--color-interactive);
    outline-offset: var(--space-1);
  }

  .look__all input:focus-visible + img {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-1);
  }

  .look__all span {
    font-size: var(--text-sm);
  }

  button {
    justify-self: start;
    min-height: var(--space-11);
    margin-top: var(--space-2);
    padding-inline: var(--space-4);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text);
    font: inherit;
    cursor: pointer;
  }

  button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  @media (--below-md) {
    .look__now {
      grid-template-columns: minmax(0, 1fr);
    }

    .look__all {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
