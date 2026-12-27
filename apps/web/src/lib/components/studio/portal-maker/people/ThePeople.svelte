<!--
  @component ThePeople

  Who is inside, how they got in, and how far they have come, a line for each
  stage as visitors have it now. Nothing is changed here.

  How many are inside is known from the moment the portal is opened, so a read
  that fails is never taken for nobody.

  @prop maker   The portal being worked on
  @prop onsee   Open a stage on the path, by its id
  @prop oncopy  Copy the portal's link
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { romanOf } from '$lib/for-you/portal-path';
  import type { Maker } from '$lib/portal-maker/maker.svelte';
  import { minutesIn, stageAt } from '$lib/portal-maker/path';
  import { stageName } from '$lib/portal-maker/path-moves';
  import type { PeoplePeriod } from '$lib/portal-maker/people.svelte';
  import {
    comeOf,
    finishedOf,
    gapOf,
    headOf,
    insideOf,
    kindsOf,
    reachedOf,
    timeOf,
  } from '$lib/portal-maker/people-words';
  import { hours } from '$lib/portals/hours';
  import * as m from '$paraglide/messages';

  interface Props {
    maker: Maker;
    onsee: (stage: string) => void;
    oncopy: () => void;
  }
  const { maker, onsee, oncopy }: Props = $props();

  // Read once when it is opened: a creator who comes back sees who came since.
  onMount(() => void maker.peopleRead.read());

  const { now, latest, trouble, period } = $derived(maker.peopleRead);
  const people = $derived(latest ?? maker.people);
  const inside = $derived(insideOf(people));

  const come = $derived(comeOf(maker.live?.stages ?? [], latest?.reached));
  const most = $derived(Math.max(inside, ...come.map((one) => one.people ?? 0)));
  const gap = $derived(gapOf(come));
  /** Only a stage that is still in the draft can be opened. */
  const isThere = (stage: string) => stageAt(maker.desk.doc, stage) >= 0;

  const PERIODS: [PeoplePeriod, () => string][] = [
    ['7d', m.portal_maker_people_days_7],
    ['30d', m.portal_maker_people_days_30],
    ['90d', m.portal_maker_people_days_90],
    ['all', m.portal_maker_people_days_all],
  ];
</script>

<div class="people">
  <header>
    <h2>{headOf(inside)}</h2>
    {#if inside}
      <p>
        {kindsOf(people)}
        {#if latest}{finishedOf(latest.finished)}{/if}
      </p>
    {:else if maker.state === 'live'}
      <p>{m.portal_maker_people_none_live()}</p>
      <button type="button" onclick={oncopy}>{m.portal_maker_menu_copy_link()}</button>
    {:else}
      <p>{m.portal_maker_people_none_off()}</p>
    {/if}
  </header>

  {#if trouble !== null}
    <div class="people__trouble" role="alert">
      <p>{trouble || m.portal_maker_people_failed()}</p>
      <button type="button" onclick={() => void maker.peopleRead.read()}>
        {m.portal_maker_list_again()}
      </button>
    </div>
  {/if}

  {#if inside && come.length && (latest || trouble === null)}
    <ol aria-busy={!latest}>
      {#each come as { stage, people: count }, i (stage.id)}
        {@const name = stageName(stage, i)}
        <li>
          <span class="people__n" aria-hidden="true">{romanOf(i + 1)}</span>
          {#if isThere(stage.id)}
            <button
              type="button"
              class="people__stage"
              aria-label={m.portal_maker_people_see({ name })}
              onclick={() => onsee(stage.id)}>{name}</button>
          {:else}
            <span class="people__stage">{name}</span>
          {/if}
          <span class="people__bar" data-waits={count === null ? '' : undefined}>
            {#if count !== 0}<i style:--of={count && most ? count / most : 0}></i>{/if}
          </span>
          <span class="people__count">{count === null ? '' : reachedOf(count, i)}</span>
        </li>
      {/each}
    </ol>
    {#if gap}
      {@const before = come[gap.at - 1].stage}
      {@const long = minutesIn(before, maker.pieces.named)}
      <p class="people__gap">
        <b>
          {m.portal_maker_people_gap({
            count: gap.people,
            name: stageName(come[gap.at].stage, gap.at),
          })}
        </b>
        {m.portal_maker_people_gap_most()}
        {#if long}{m.portal_maker_people_gap_long({ length: hours(long) })}{/if}
        {#if isThere(before.id)}
          <button type="button" onclick={() => onsee(before.id)}>
            {m.portal_maker_people_gap_see()}
          </button>
        {/if}
      </p>
    {/if}
  {/if}

  <section aria-labelledby="people-time">
    <h3 id="people-time">{m.portal_maker_people_time()}</h3>
    <div class="people__time" role="group" aria-labelledby="people-time">
      {#each PERIODS as [id, label] (id)}
        <button
          type="button"
          aria-pressed={id === period}
          onclick={() => void maker.peopleRead.over(id)}>{label()}</button>
      {/each}
    </div>
    <p role="status" aria-busy={!now && trouble === null}>
      {#if now}
        {timeOf(now)}
      {:else}
        {trouble === null ? m.portal_maker_people_reading() : m.portal_maker_people_time_failed()}
      {/if}
    </p>
  </section>
</div>

<style>
  .people {
    display: grid;
    gap: var(--space-8);
    max-width: 52rem;
  }

  header {
    display: grid;
    justify-items: start;
    gap: var(--space-2);
  }

  /* With their class: the brand has a rule for headings as strong as `h2` alone. */
  .people h2 {
    margin: 0;
    font-size: var(--text-3xl);
    line-height: var(--leading-tight);
    color: var(--color-text);
  }

  .people h3 {
    margin: 0;
    font-size: var(--text-lg);
    color: var(--color-text);
  }

  p {
    margin: 0;
    max-width: 62ch;
    color: var(--color-text-secondary);
  }

  /* As wide as the widest number, and the counts have their room before they come. */
  ol {
    display: grid;
    grid-template-columns: max-content minmax(0, 14rem) minmax(0, 1fr) minmax(7rem, max-content);
    column-gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: subgrid;
    grid-column: 1 / -1;
    align-items: center;
    min-height: var(--space-12);
  }

  .people__n {
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    color: var(--color-text);
  }

  .people__stage {
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    line-height: var(--leading-snug);
    text-align: start;
    color: var(--color-text);
    overflow-wrap: anywhere;
  }

  .people__bar {
    height: var(--space-3);
  }

  .people__bar i {
    display: block;
    width: calc(var(--of) * 100%);
    min-width: var(--border-width-thick);
    height: 100%;
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
    background-color: var(--color-interactive);
  }

  .people__bar[data-waits] i {
    width: 100%;
    background-color: var(--color-surface-secondary);
  }

  .people__count {
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .people__gap {
    margin-top: var(--space-4);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
    color: var(--color-text);
  }

  /* In a line of words it is as high as a finger, and the line is not. */
  .people__gap button {
    margin-block: calc(-1 * var(--space-3));
  }

  .people__trouble {
    display: grid;
    justify-items: start;
  }

  section {
    display: grid;
    gap: var(--space-2);
  }

  .people__time {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--space-5);
  }

  /* As tall while it is read as when it is there. */
  section p {
    min-height: 1.6em;
  }

  button {
    min-height: var(--space-11);
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    cursor: pointer;
  }

  button:not(.people__stage, [aria-pressed]) {
    font-weight: var(--font-medium);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  button.people__stage {
    font-family: var(--font-heading);
    font-size: var(--text-lg);
  }

  button.people__stage:hover {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .people__time button {
    border-bottom: var(--border-width-thick) solid transparent;
    color: var(--color-text-secondary);
  }

  .people__time button[aria-pressed='true'] {
    border-color: var(--color-text);
    color: var(--color-text);
    font-weight: var(--font-medium);
  }

  button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* A phone: the name and the count over the bar. */
  @media (--below-md) {
    ol {
      grid-template-columns: max-content minmax(0, 1fr) minmax(6.5rem, max-content);
      column-gap: var(--space-3);
    }

    li {
      padding-block: var(--space-2);
    }

    .people__count {
      text-align: end;
    }

    .people__bar {
      grid-row: 2;
      grid-column: 1 / -1;
    }
  }
</style>
