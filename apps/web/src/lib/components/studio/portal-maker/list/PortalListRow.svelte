<!--
  @component PortalListRow

  One portal in the list: its cover, its name, what state it is in, its length
  drawn stage by stage, what it earned, who is inside, and the one thing it
  wants next. The name opens it on its path; the press at the end of the row
  leads to the step where the thing it wants is done.

  @prop row       The portal
  @prop longest   The longest portal's minutes, which its length is drawn against
  @prop earnings  What it earned; null when it sold nothing; undefined while unknown
  @prop onsale    Take it off sale, or put it back
  @prop onfront   Show it on the landing page, or not
  @prop ondelete  Delete a draft
-->
<script lang="ts">
  import type { PortalEarnings, PortalRow } from '@codex/shared-types';
  import * as DropdownMenu from '$lib/components/ui/DropdownMenu';
  import RowActionsMenu from '$lib/components/studio/list-toolbar/RowActionsMenu.svelte';
  import { formatCleanPrice } from '$lib/page-builder/offer-paths';
  import {
    portalHref,
    quietOf,
    scaleOf,
    sizeLine,
    stateWord,
    wantOf,
  } from '$lib/portal-maker/row-words';
  import { romanOf } from '$lib/for-you/portal-path';
  import { formatRelativeTime } from '$lib/utils/format';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';

  interface Props {
    row: PortalRow;
    longest: number;
    earnings: PortalEarnings | null | undefined;
    onsale: (row: PortalRow, on: boolean) => void;
    onfront: (row: PortalRow, on: boolean) => void;
    ondelete: (row: PortalRow) => void;
  }

  const { row, longest, earnings, onsale, onfront, ondelete }: Props = $props();

  const name = $derived(row.title.trim() || m.portal_maker_row_no_name());
  const want = $derived(wantOf(row));
  const scale = $derived(scaleOf(row, longest));
  const payments = $derived.by(() => {
    if (!earnings?.payments) return m.portal_maker_row_no_payments();
    return earnings.payments === 1
      ? m.portal_maker_row_payments_one()
      : m.portal_maker_row_payments({ count: earnings.payments });
  });
</script>

<li class="portal-row" data-state={row.state}>
  <a
    class="portal-row__open"
    class:measured={scale.parts.length > 0}
    href={portalHref(row.id)}
  >
    <span class="portal-row__cover">
      {#if row.cover}
        <img src={getThumbnailUrl(row.cover, 'sm')} alt="" loading="lazy" />
      {:else}
        <span aria-hidden="true">{name.charAt(0)}</span>
      {/if}
    </span>
    <span class="portal-row__words">
      <span class="portal-row__name">{name}</span>
      <span class="portal-row__facts">
        <span class="portal-row__state">{stateWord(row.state)}</span>
        {#if row.onFront}<span>{m.portal_maker_row_on_front()}</span>{/if}
        <span>{sizeLine(row)}</span>
      </span>
    </span>
  </a>

  {#if scale.parts.length}
    <span class="portal-row__scale" aria-hidden="true" style:--share={scale.share}>
      {#each scale.parts as part, i (i)}
        <span style:flex-grow={part}>{romanOf(i + 1)}</span>
      {/each}
    </span>
  {/if}

  {#if row.state === 'draft'}
    <p class="portal-row__changed">
      {m.portal_maker_row_changed({ when: formatRelativeTime(row.changedAt) })}
    </p>
  {:else}
    <p class="portal-row__figure" data-figure="earned">
      {#if earnings !== undefined}
        <b>{formatCleanPrice(earnings?.pence ?? 0)}</b> <span>{payments}</span>
      {/if}
    </p>
    <p class="portal-row__figure" data-figure="inside">
      <b>{row.inside}</b> <span>{m.portal_maker_row_inside()}</span>
    </p>
  {/if}

  <div class="portal-row__want">
    {#if want}
      <a href={portalHref(row.id, want.step)}>
        <span>{want.text}</span>
        <b>{want.act}</b>
      </a>
    {:else}
      <span>{quietOf(row)}</span>
    {/if}
  </div>

  <div class="portal-row__more">
    <RowActionsMenu label={m.portal_maker_menu_label({ title: name })}>
      {#if row.state === 'draft'}
        <DropdownMenu.Item href={portalHref(row.id, 'publish')}>
          {m.portal_maker_menu_publish()}
        </DropdownMenu.Item>
      {:else if row.pageUp}
        <!-- Off sale, its address still opens, and says so. -->
        <DropdownMenu.Item href="/journeys/{row.slug}">
          {m.portal_maker_menu_open()}
        </DropdownMenu.Item>
      {/if}
      {#if row.state === 'live'}
        <DropdownMenu.Item onclick={() => onfront(row, !row.onFront)}>
          {row.onFront
            ? m.portal_maker_menu_front_off()
            : m.portal_maker_menu_front_on()}
        </DropdownMenu.Item>
      {/if}
      <DropdownMenu.Item href="/studio/portals/{row.id}/see">
        {m.portal_maker_menu_see()}
      </DropdownMenu.Item>
      {#if row.state !== 'draft'}
        <DropdownMenu.Item href={portalHref(row.id, 'people')}>
          {m.portal_maker_menu_people()}
        </DropdownMenu.Item>
        <DropdownMenu.Item onclick={() => onsale(row, row.state === 'off')}>
          {row.state === 'off' ? m.portal_maker_menu_on() : m.portal_maker_menu_off()}
        </DropdownMenu.Item>
      {:else if !row.inside}
        <DropdownMenu.Item class="row-actions-danger" onclick={() => ondelete(row)}>
          {m.portal_maker_menu_delete()}
        </DropdownMenu.Item>
      {/if}
    </RowActionsMenu>
  </div>
</li>

<style>
  .portal-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto var(--space-10);
    align-items: center;
    gap: var(--space-3);
    padding-block: var(--space-4);
    border-bottom: var(--border-width) var(--border-style) var(--color-border);
  }

  .portal-row__open {
    grid-column: 1 / 3;
    display: grid;
    grid-template-columns: var(--space-24) minmax(0, 1fr);
    align-items: center;
    gap: var(--space-3);
    color: inherit;
    text-decoration: none;
    border-radius: var(--radius-md);
  }

  .portal-row__cover {
    display: grid;
    place-items: center;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
    color: var(--color-text-secondary);
    font-family: var(--font-heading);
    font-size: var(--text-xl);
  }

  .portal-row__cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .portal-row__words {
    display: grid;
    gap: var(--space-1);
    min-width: 0;
  }

  .portal-row__name {
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    line-height: var(--leading-tight);
    color: var(--color-text);
    text-wrap: balance;
    overflow-wrap: anywhere;
  }

  .portal-row__open:hover .portal-row__name {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .portal-row__facts {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--space-3);
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .portal-row__state {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    color: var(--color-text);
  }

  .portal-row__state::before {
    content: '';
    width: var(--space-2);
    height: var(--space-2);
    border-radius: var(--radius-full);
    background-color: var(--color-text-secondary);
  }

  .portal-row[data-state='live'] .portal-row__state::before {
    background-color: var(--color-success);
  }

  .portal-row[data-state='draft'] .portal-row__state::before {
    background-color: transparent;
    box-shadow: inset 0 0 0 var(--border-width-thick) var(--color-text-secondary);
  }

  .portal-row__scale {
    grid-column: 1 / -1;
    display: flex;
    gap: var(--space-0-5);
    width: calc(100% * var(--share));
  }

  .portal-row__scale > span {
    flex-basis: 0;
    min-width: 0;
    overflow: hidden;
    padding-block: var(--space-0-5);
    border-radius: var(--radius-sm);
    background-color: var(--color-surface-tertiary);
    color: var(--color-text-secondary);
    font-family: var(--font-heading);
    font-size: var(--text-xs);
    text-align: center;
  }

  .portal-row__figure,
  .portal-row__changed {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .portal-row__figure b {
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
  }

  .portal-row__figure[data-figure='inside'] {
    grid-column: 2 / 4;
    justify-self: end;
  }

  .portal-row__want {
    grid-column: 1 / -1;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .portal-row__want a {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    min-height: var(--space-11);
    padding-inline: var(--space-3);
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
    color: var(--color-text);
    text-decoration: none;
  }

  .portal-row__want b {
    flex: none;
    font-weight: var(--font-semibold);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .portal-row__more {
    grid-column: 3;
    grid-row: 1;
    justify-self: end;
    align-self: start;
  }

  .portal-row a:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  @media (--breakpoint-lg) {
    .portal-row {
      /* From the row's start to its words: the picture, and the gap after it. */
      --beside: calc(var(--space-32) + var(--space-4));
      grid-template-columns:
        minmax(0, 1fr) minmax(0, 8rem) minmax(0, 4rem)
        var(--space-10);
      gap: var(--space-3) var(--space-5);
    }

    .portal-row__open {
      grid-column: 1;
      grid-row: 1;
      grid-template-columns: var(--space-32) minmax(0, 1fr);
      gap: var(--space-4);
    }

    /* The bar stands under the words, beside the picture, and is pressed with
       them: it lies in the room they leave for it. */
    .portal-row__open.measured .portal-row__words {
      padding-bottom: var(--space-8);
    }

    .portal-row__scale {
      grid-column: 1;
      grid-row: 1;
      align-self: end;
      width: calc((100% - var(--beside)) * var(--share));
      margin-inline-start: var(--beside);
      pointer-events: none;
    }

    .portal-row__figure,
    .portal-row__changed {
      grid-column: 2;
      grid-row: 1;
    }

    .portal-row__changed {
      grid-column: 2 / 4;
    }

    .portal-row__figure span {
      display: block;
    }

    .portal-row__figure[data-figure='inside'] {
      grid-column: 3;
      justify-self: start;
    }

    /* What it wants has a line of its own until there is room beside the rest. */
    .portal-row__want {
      grid-row: 2;
      margin-inline-start: var(--beside);
    }

    .portal-row__more {
      grid-column: 4;
      align-self: center;
    }
  }

  @media (--breakpoint-xl) {
    .portal-row {
      grid-template-columns:
        minmax(0, 1fr) minmax(0, 9rem) minmax(0, 5rem) minmax(0, 17rem)
        var(--space-10);
    }

    .portal-row__want {
      grid-column: 4;
      grid-row: 1;
      margin-inline-start: 0;
    }

    .portal-row__want a {
      display: grid;
      justify-content: start;
      gap: 0;
      padding-block: var(--space-2);
    }

    .portal-row__more {
      grid-column: 5;
    }
  }
</style>
