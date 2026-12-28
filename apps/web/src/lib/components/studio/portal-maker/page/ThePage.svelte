<!--
  @component ThePage

  The page's own step: its parts, in the order a visitor meets them. One that
  is opened shows its boxes, and the real page beside it goes there. The parts a
  page can do without have a switch; left off, their words are kept.

  On a phone the parts are a row over the page, and the open one stands between.

  @prop maker    The portal being worked on
  @prop at       The part of the page that is in view
  @prop onsee    Bring the page to a part
  @prop onshow   Bring the page itself into view: on a phone it is below
  @prop onwrite  Open the step a part's words are written on, at that part
  @prop onlook   Open where the page's look is chosen
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import type { Maker } from '$lib/portal-maker/maker.svelte';
  import { answerOf, cardOf, leftOutBy, offeredWith } from '$lib/portal-maker/page-cards';
  import { letOn, looksOf, type PagePlace, placeAt, placesOf } from '$lib/portal-maker/page-list';
  import type { PagePart } from '$lib/portal-maker/page-talk';
  import { askOf, wordsOf } from '$lib/portal-maker/page-words';
  import * as m from '$paraglide/messages';
  import RoomySwitch from '../RoomySwitch.svelte';
  import OldWords from './OldWords.svelte';
  import PartWords from './PartWords.svelte';

  interface Props {
    maker: Maker;
    at?: PagePart | null;
    onsee: (part: PagePart) => void;
    onshow: () => void;
    onwrite: (part: PagePart) => void;
    onlook: () => void;
  }
  const { maker, at = null, onsee, onshow, onwrite, onlook }: Props = $props();

  const id = $props.id();
  const beside = new MediaQuery('(min-width: 64rem)');
  const doc = $derived(maker.desk.doc);
  const card = $derived(cardOf(maker.shown.page));
  const places = $derived(placesOf(doc, card));

  let openId = $state<string | null>(null);
  const opened = $derived(places.find((place) => place.id === openId) ?? null);
  let root: HTMLElement | undefined = $state();

  // On a phone the names are a row: the one in view is brought into the row.
  $effect(() => {
    const name = at && root?.querySelector<HTMLElement>('.page__parts [data-at]');
    const row = name && name.parentElement;
    if (!row || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: name.offsetLeft - row.offsetLeft - 16, behavior: 'smooth' });
  });

  // The first words of a part bring it onto the page. The page goes there, and
  // once it has it: it is told of the words after this. Written on the page
  // itself, they are under the hand already.
  let waits: string | null = null;
  $effect(() => {
    if (!opened) return;
    const { id: part, missing, on } = opened;
    const came = waits === part && !missing && on !== false;
    waits = missing ? part : null;
    if (came && root?.contains(document.activeElement)) void tick().then(() => onsee(part));
  });

  function press(place: PagePlace): void {
    openId = openId === place.id ? null : place.id;
    // Left off, it is not on the page to go to.
    if (openId && place.on !== false) onsee(place.id);
  }

  /** The page was pressed there: its boxes, and the cursor in the first. */
  export async function open(part: PagePart): Promise<void> {
    const place = placeAt(places, part);
    if (!place) return;
    openId = place.id;
    await tick();
    root?.querySelector<HTMLElement>('[data-words] :is(textarea, button)')?.focus();
  }

  /** A text is being written on the page there: its boxes, and the cursor stays. */
  export function reveal(part: PagePart): void {
    openId = placeAt(places, part)?.id ?? openId;
  }

  let old: ReturnType<typeof OldWords> | undefined = $state();
  /** Come to from another step: the words of its old page, unfolded. */
  export function showOldWords(): void {
    old?.show();
  }

  function turn(place: PagePlace, on: boolean): void {
    maker.desk.edit((d) => letOn(d, card, place.id, on));
    onsee(on ? place.id : 'start');
  }

  // ── What this page has no place for ──
  const HERE = ['forYou', 'after', 'needs', 'guide', 'guidePicture', 'voices', 'faq'] as const;
  const kept = $derived(
    leftOutBy(card, doc).filter((field) => (HERE as readonly string[]).includes(field))
  );

  const look = $derived(
    [
      wordsOf(card).name(),
      ...looksOf(card).flatMap((question) => {
        if (question.kind !== 'choice') return [];
        const now = answerOf(doc, card, question);
        return now ? (askOf(card, question.key).options?.[now]?.() ?? []) : [];
      }),
    ].join(', ')
  );
  const many = $derived(offeredWith(maker.shown.page).length > 1);
</script>

{#snippet toggle(place: PagePlace)}
  {#if place.on !== null}
    <RoomySwitch
      checked={place.on}
      aria-label={m.portal_maker_page_show({ part: place.name })}
      onCheckedChange={(on) => turn(place, on)}
    />
  {/if}
{/snippet}

{#snippet words(place: PagePlace)}
  <div class="part__words" id="{id}-words" data-words>
    {#if !beside.current && place.on !== null}
      <div class="part__top">
        <span>{place.name}{#if place.missing}<small>{place.missing}</small>{/if}</span>
        {@render toggle(place)}
      </div>
    {/if}
    <PartWords {maker} {card} {place} ongo={() => onwrite(place.id)} />
    {#if !beside.current && place.on !== false}
      <button
        type="button"
        class="part__see"
        onclick={() => {
          onsee(place.id);
          onshow();
        }}>{m.portal_maker_page_see_it()}</button>
    {/if}
  </div>
{/snippet}

<div class="page" bind:this={root}>
  <p class="page__intro">
    {m.portal_maker_page_intro()}
    {#if beside.current}{m.portal_maker_page_intro_more()}{/if}
  </p>

  <ol class="page__parts" aria-label={m.portal_maker_page_parts()}>
    {#each places as place (place.id)}
      <li
        data-open={openId === place.id ? '' : undefined}
        data-at={at === place.id ? '' : undefined}
        data-off={place.on === false ? '' : undefined}>
        <div class="part">
          <button
            type="button"
            aria-current={at === place.id ? 'true' : undefined}
            aria-expanded={openId === place.id}
            aria-controls={openId === place.id ? `${id}-words` : undefined}
            onclick={() => press(place)}
          >
            {place.name}
            {#if place.missing && place.on !== false}<small>{place.missing}</small>{/if}
          </button>
          {#if beside.current}{@render toggle(place)}{/if}
        </div>
        {#if beside.current && openId === place.id}{@render words(place)}{/if}
      </li>
    {/each}
  </ol>
  {#if !beside.current && opened}{@render words(opened)}{/if}

  {#if many || looksOf(card).length}
    <div class="page__look">
      <p>{m.portal_maker_page_look()}<b>{look}</b></p>
      <button type="button" onclick={onlook}>
        {many ? m.portal_maker_page_look_choose() : m.portal_maker_page_look_change()}
      </button>
    </div>
  {/if}

  {#if kept.length}
    <!-- Folded on a phone, where the page itself comes next. -->
    <details open={beside.current}>
      <summary>{m.portal_maker_page_kept()}</summary>
      <p>{m.portal_maker_page_kept_help()}</p>
      <PartWords
        {maker}
        {card}
        place={{ id: 'kept', fields: kept, asks: [], step: null, on: null }}
        ongo={() => {}}
      />
    </details>
  {/if}
  <OldWords bind:this={old} {doc} />
</div>

<style>
  .page {
    display: grid;
    gap: var(--space-4);
  }

  p {
    margin: 0;
    color: var(--color-text-secondary);
  }

  .page__parts {
    display: flex;
    gap: 0 var(--space-4);
    margin: 0;
    padding: 0;
    overflow-x: auto;
    scrollbar-width: none;
    border-bottom: var(--border-width) var(--border-style) var(--color-border);
    list-style: none;
  }

  .page__parts li {
    flex: none;
  }

  .part {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .part button {
    min-height: var(--space-11);
    padding: 0;
    border: 0;
    border-bottom: var(--border-width-thick) solid transparent;
    background: none;
    color: var(--color-text-secondary);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  /* There is no room for it in a row: the open one says it. */
  .part button small {
    display: none;
  }

  :is([data-open], [data-at]) .part button {
    color: var(--color-text);
    font-weight: var(--font-medium);
  }

  [data-at] .part button {
    border-color: var(--color-text);
  }

  [data-off] .part button {
    text-decoration: line-through;
  }

  small {
    display: block;
    font-size: var(--text-sm);
    font-weight: var(--font-normal);
    color: var(--color-text-secondary);
  }

  .part__words {
    display: grid;
    gap: var(--space-4);
    padding-bottom: var(--space-5);
  }

  .part__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    min-height: var(--space-11);
    font-weight: var(--font-medium);
    color: var(--color-text);
  }

  .page__look {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-4);
  }

  .part__see {
    justify-self: start;
  }

  .page__look b {
    display: block;
    font-weight: var(--font-medium);
    color: var(--color-text);
  }

  .page__look button,
  .part__see {
    min-height: var(--space-11);
    padding-inline: var(--space-4);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text);
    font: inherit;
    cursor: pointer;
  }

  summary {
    min-height: var(--space-11);
    align-content: center;
    font-weight: var(--font-medium);
    color: var(--color-text);
    cursor: pointer;
  }

  details p {
    margin-bottom: var(--space-3);
  }

  .page__intro {
    font-size: var(--text-sm);
  }

  :is(button, summary):focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: calc(-1 * var(--space-0-5));
  }

  @media (--breakpoint-lg) {
    .page__intro {
      font-size: inherit;
    }

    .page__parts {
      display: block;
      overflow: visible;
      border-bottom: 0;
    }

    .page__parts li {
      border-top: var(--border-width) var(--border-style) var(--color-border);
    }

    .page__parts li:last-child {
      border-bottom: var(--border-width) var(--border-style) var(--color-border);
    }

    /* The one in view, as a place in the list and not a line under it. */
    .part {
      margin-inline: calc(-1 * var(--space-2));
      padding-inline: var(--space-2);
    }

    [data-at] .part {
      background-color: var(--color-surface-secondary);
    }

    .part button {
      flex: 1;
      min-width: 0;
      min-height: var(--space-12);
      border-bottom: 0;
      color: var(--color-text);
    }

    .part button small {
      display: block;
    }

    [data-off] .part button {
      color: var(--color-text-secondary);
      text-decoration: none;
    }
  }
</style>
