<!--
  @component MakerFrame

  What stays while a portal is worked on: its name and state, whether what was
  written is saved, undo and redo, the way to Publish, and the steps in the
  order a creator thinks. The step's own work and the page beside it are given.

  WHAT IS SAID ABOUT SAVING IS ALWAYS TRUE. "Saved" is only said once the
  server has it. When it hasn't, the words are on this device, and that is what
  is said.

  CHANGED SOMEWHERE ELSE is answered here, because it can happen on any step:
  nothing more is sent until the creator chooses, and the version that loses is
  put aside, never thrown away.

  @prop desk      The draft being worked on
  @prop title     Its name, as typed
  @prop portal    What is known of it beside the draft
  @prop step      The step that is open
  @prop changes   How many changes wait for a publish
  @prop wants     The steps where something is missing
  @prop ontheirs  Read the other version, and take it
  @prop onaside   Make what was put aside the draft again
  @prop oncopylink, oncopy, onsale, onfront, ondelete  From the More menu
-->
<script lang="ts">
  import type { PortalState } from '@codex/shared-types';
  import type { Snippet } from 'svelte';
  import {
    ArrowLeftIcon,
    CheckIcon,
    EyeIcon,
    RedoIcon,
    UndoIcon,
  } from '$lib/components/ui/Icon';
  import * as DropdownMenu from '$lib/components/ui/DropdownMenu';
  import RowActionsMenu from '$lib/components/studio/list-toolbar/RowActionsMenu.svelte';
  import type { Desk } from '$lib/portal-maker/desk.svelte';
  import { type MakerStep, portalHref, stateWord, whenOf } from '$lib/portal-maker/row-words';
  import * as m from '$paraglide/messages';

  interface Props {
    desk: Pick<
      Desk<object>,
      | 'saving'
      | 'unsent'
      | 'stale'
      | 'leftBehind'
      | 'canUndo'
      | 'canRedo'
      | 'undo'
      | 'redo'
      | 'keepMine'
      | 'letGo'
    >;
    title: string;
    portal: {
      id: string;
      slug: string;
      state: PortalState;
      pageUp: boolean;
      onFront: boolean;
      inside: number;
    };
    step: MakerStep;
    changes: number;
    wants: readonly MakerStep[];
    ontheirs: () => void;
    onaside: () => void;
    oncopylink: () => void;
    oncopy: () => void;
    onsale: (on: boolean) => void;
    onfront: (on: boolean) => void;
    ondelete: () => void;
    /** The step's own work. */
    children: Snippet;
    /** The page beside it. */
    beside?: Snippet;
  }

  const {
    desk,
    title,
    portal,
    step,
    changes,
    wants,
    ontheirs,
    onaside,
    oncopylink,
    oncopy,
    onsale,
    onfront,
    ondelete,
    children,
    beside,
  }: Props = $props();

  const LABELS: Record<MakerStep, () => string> = {
    about: () => m.portal_maker_step_about(),
    path: () => m.portal_maker_step_path(),
    page: () => m.portal_maker_step_page(),
    price: () => m.portal_maker_step_price(),
    publish: () => m.portal_maker_step_publish(),
    people: () => m.portal_maker_step_people(),
  };
  // A draft was never on sale, so nobody is inside to look at.
  const steps = $derived<MakerStep[]>([
    'about',
    'path',
    'page',
    'price',
    'publish',
    ...(portal.state === 'draft' ? [] : (['people'] as const)),
  ]);
  const name = $derived(title.trim() || m.portal_maker_row_no_name());

  const stateLine = $derived.by(() => {
    if (portal.state === 'draft') return m.portal_maker_bar_draft();
    if (portal.state === 'live' && changes)
      return changes === 1
        ? m.portal_maker_bar_live_changes_one()
        : m.portal_maker_bar_live_changes({ count: changes });
    return stateWord(portal.state);
  });
  /** The same on a phone, where the name has the room. */
  const stateShort = $derived.by(() => {
    if (portal.state !== 'live' || !changes) return stateWord(portal.state);
    return changes === 1
      ? m.portal_maker_bar_live_changes_short_one()
      : m.portal_maker_bar_live_changes_short({ count: changes });
  });
  const publishShort = $derived(
    portal.state === 'off' ? m.portal_maker_publish_again_short() : m.portal_maker_publish()
  );
  const publishWord = $derived.by(() => {
    if (portal.state === 'off') return m.portal_maker_publish_again();
    if (portal.state === 'draft') return m.portal_maker_publish();
    return changes === 1
      ? m.portal_maker_publish_changes_one()
      : m.portal_maker_publish_changes({ count: changes });
  });
  const published = $derived(portal.state === 'live' && !changes);

  const saved = $derived.by(() => {
    if (desk.stale) return '';
    switch (desk.saving.status) {
      case 'pending':
      case 'saving':
        return m.portal_maker_save_saving();
      case 'saved':
        return portal.state === 'live' && changes
          ? m.portal_maker_save_saved_live()
          : m.portal_maker_save_saved();
      default:
        return '';
    }
  });
  const failed = $derived(!desk.stale && desk.unsent && desk.saving.status === 'error');

  /** How tall the bar is, for what stands still under it. */
  let top = $state(0);

  // On a phone the steps are wider than the screen: the one that is open is
  // brought into view. Along the bar only, so the page itself never moves.
  let bar: HTMLElement | undefined = $state();
  $effect(() => {
    void step;
    const open = bar?.querySelector('[aria-current]')?.getBoundingClientRect();
    if (!bar || !open) return;
    const room = bar.getBoundingClientRect();
    bar.scrollLeft += open.left - room.left - (room.width - open.width) / 2;
  });

  /** In a box that is being typed in, the keys belong to the box. */
  function onkeydown(event: KeyboardEvent): void {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest('input, textarea, select, [contenteditable]')
    )
      return;
    const key = event.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    if (key === 'y' || event.shiftKey) desk.redo();
    else desk.undo();
  }
</script>

<svelte:window {onkeydown} />

<div class="maker" data-studio-fullbleed data-step={step} style:--maker-top="{top}px">
  <header class="maker__top" bind:offsetHeight={top}>
    <div class="maker__bar">
      <a class="maker__icon" href="/studio/portals" aria-label={m.portal_maker_bar_all()}>
        <ArrowLeftIcon size={20} />
      </a>
      <div class="maker__name">
        <h1>{name}</h1>
        <p data-state={portal.state}>
          <span class="maker__wide">{stateLine}</span>
          <span class="maker__short" aria-hidden="true">{stateShort}</span>
        </p>
      </div>

      <p class="maker__saved" role="status">{saved}</p>
      <button
        type="button"
        class="maker__icon maker__turn"
        aria-label={m.portal_maker_bar_undo()}
        disabled={!desk.canUndo}
        onclick={() => desk.undo()}
      >
        <UndoIcon size={18} />
      </button>
      <button
        type="button"
        class="maker__icon maker__turn"
        aria-label={m.portal_maker_bar_redo()}
        disabled={!desk.canRedo}
        onclick={() => desk.redo()}
      >
        <RedoIcon size={18} />
      </button>
      <a
        class="maker__icon maker__look"
        href="/studio/portals/{portal.id}/see"
        aria-label={m.portal_maker_bar_see()}
      >
        <EyeIcon size={20} /><span class="maker__see">{m.portal_maker_bar_see()}</span>
      </a>
      {#if published}
        <span class="maker__done"><CheckIcon size={16} />{m.portal_maker_publish_done()}</span>
      {:else if step !== 'publish'}
        <a
          class="maker__publish"
          href={portalHref(portal.id, 'publish')}
          aria-label={publishWord}
        >
          <span class="maker__wide">{publishWord}</span>
          <span class="maker__short">{publishShort}</span>
        </a>
      {/if}
      <RowActionsMenu label={m.portal_maker_bar_more()}>
        <!-- On a phone the bar has no room for these two, so they are here. -->
        <DropdownMenu.Item
          class="maker-menu-turn"
          disabled={!desk.canUndo}
          onclick={() => desk.undo()}
        >
          {m.portal_maker_bar_undo()}
        </DropdownMenu.Item>
        <DropdownMenu.Item
          class="maker-menu-turn"
          disabled={!desk.canRedo}
          onclick={() => desk.redo()}
        >
          {m.portal_maker_bar_redo()}
        </DropdownMenu.Item>
        {#if portal.pageUp}
          <DropdownMenu.Item href="/journeys/{portal.slug}">
            {m.portal_maker_menu_open()}
          </DropdownMenu.Item>
          <DropdownMenu.Item onclick={oncopylink}>
            {m.portal_maker_menu_copy_link()}
          </DropdownMenu.Item>
        {/if}
        {#if portal.state === 'live'}
          <DropdownMenu.Item onclick={() => onfront(!portal.onFront)}>
            {portal.onFront
              ? m.portal_maker_menu_front_off()
              : m.portal_maker_menu_front_on()}
          </DropdownMenu.Item>
        {/if}
        <DropdownMenu.Item onclick={oncopy}>{m.portal_maker_menu_copy()}</DropdownMenu.Item>
        {#if portal.state !== 'draft'}
          <DropdownMenu.Item onclick={() => onsale(portal.state === 'off')}>
            {portal.state === 'off' ? m.portal_maker_menu_on() : m.portal_maker_menu_off()}
          </DropdownMenu.Item>
        {/if}
        {#if !portal.inside}
          <DropdownMenu.Item class="row-actions-danger" onclick={ondelete}>
            {m.portal_maker_menu_delete()}
          </DropdownMenu.Item>
        {/if}
      </RowActionsMenu>
    </div>

    <nav class="maker__steps" bind:this={bar} aria-label={m.portal_maker_steps()}>
      {#each steps as id (id)}
        {@const marked = id === 'publish' ? changes > 0 : wants.includes(id)}
        <a href={portalHref(portal.id, id)} aria-current={id === step ? 'page' : undefined}>
          {LABELS[id]()}
          {#if marked}
            <span
              class="maker__mark"
              role="img"
              aria-label={id === 'publish'
                ? m.portal_maker_step_changes()
                : m.portal_maker_step_wants()}
            ></span>
          {/if}
        </a>
      {/each}
    </nav>

    <!-- In what stays: until it is answered nothing is saved, wherever they are. -->
    {#if desk.stale}
      <div class="maker__note" role="alert">
        <p>
          <b>
            {desk.stale.by
              ? m.portal_maker_stale_by({ name: desk.stale.by, when: whenOf(desk.stale.at) })
              : m.portal_maker_stale({ when: whenOf(desk.stale.at) })}
          </b>
          {m.portal_maker_stale_body()}
        </p>
        <button type="button" onclick={ontheirs}>{m.portal_maker_stale_theirs()}</button>
        <button type="button" onclick={() => desk.keepMine()}>
          {m.portal_maker_stale_mine()}
        </button>
      </div>
    {/if}
  </header>

  {#if failed}
    <div class="maker__note" role="alert">
      <p>{m.portal_maker_save_failed()} {desk.saving.errorMessage ?? ''}</p>
      <button type="button" onclick={() => desk.saving.retry()}>
        {m.portal_maker_save_again()}
      </button>
    </div>
  {:else if !desk.stale && desk.leftBehind}
    <div class="maker__note">
      <p>{m.portal_maker_aside()}</p>
      <button type="button" onclick={onaside}>{m.portal_maker_aside_look()}</button>
      <button type="button" onclick={() => desk.letGo()}>{m.portal_maker_aside_go()}</button>
    </div>
  {/if}

  <div class="maker__body" data-beside={beside ? '' : undefined}>
    <div class="maker__work">{@render children()}</div>
    {#if beside}<div class="maker__beside">{@render beside()}</div>{/if}
  </div>
</div>

<style>
  .maker {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    min-height: 100dvh;
    background-color: var(--color-background);
  }

  .maker__top {
    position: sticky;
    top: 0;
    z-index: var(--z-sticky);
    --maker-side: var(--space-3);
    padding-inline: var(--maker-side);
    background-color: var(--color-background);
    border-bottom: var(--border-width) var(--border-style) var(--color-border);
  }

  .maker__bar {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    padding-top: var(--space-2);
  }

  .maker__icon {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--space-11);
    height: var(--space-11);
    border: 0;
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text);
    cursor: pointer;
  }

  .maker__icon:hover:not(:disabled) {
    background-color: var(--color-surface-secondary);
  }

  .maker__icon:disabled {
    color: var(--color-text-tertiary, var(--color-text-secondary));
    opacity: var(--opacity-50, 0.5);
    cursor: default;
  }

  .maker__name {
    flex: 1;
    min-width: 0;
  }

  .maker__name h1,
  .maker__name p {
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .maker__name h1 {
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    line-height: var(--leading-tight);
    color: var(--color-text);
  }

  .maker__name p::before {
    content: '';
    display: inline-block;
    width: var(--space-2);
    height: var(--space-2);
    margin-inline-end: var(--space-2);
    border-radius: var(--radius-full);
    background-color: var(--color-text-secondary);
  }

  .maker__name p[data-state='live']::before {
    background-color: var(--color-success);
  }

  .maker__name p[data-state='draft']::before {
    background-color: transparent;
    box-shadow: inset 0 0 0 var(--border-width-thick) var(--color-text-secondary);
  }

  .maker__short,
  .maker__see {
    display: none;
  }

  .maker__name p,
  .maker__saved {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .maker__saved {
    flex: none;
    margin: 0;
  }

  .maker__publish,
  .maker__done {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: var(--space-1);
    min-height: var(--space-11);
    padding-inline: var(--space-4);
    border-radius: var(--radius-button, var(--radius-md));
    font-weight: var(--font-semibold);
    text-decoration: none;
  }

  .maker__publish {
    background-color: var(--color-interactive);
    color: var(--color-on-interactive);
  }

  .maker__publish:hover {
    background-color: var(--color-interactive-hover);
    color: var(--color-on-interactive-hover);
  }

  .maker__done {
    color: var(--color-text-secondary);
  }

  .maker__steps {
    display: flex;
    gap: var(--space-5);
    overflow-x: auto;
    scrollbar-width: none;
  }

  .maker__steps a {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--space-11);
    border-bottom: var(--border-width-thick) solid transparent;
    color: var(--color-text-secondary);
    text-decoration: none;
  }

  .maker__steps a[aria-current] {
    border-color: var(--color-text);
    color: var(--color-text);
    font-weight: var(--font-medium);
  }

  .maker__mark {
    width: var(--space-2);
    height: var(--space-2);
    border-radius: var(--radius-full);
    background-color: var(--color-interactive);
  }

  .maker__note {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-4);
    padding: var(--space-3);
    background-color: var(--color-surface-secondary);
  }

  /* From edge to edge there too. */
  .maker__top .maker__note {
    margin-inline: calc(-1 * var(--maker-side));
  }

  .maker__note p {
    flex: 1 1 20rem;
    margin: 0;
  }

  .maker__note button {
    min-height: var(--space-11);
    padding-inline: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background-color: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    cursor: pointer;
  }

  .maker__body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
    gap: var(--space-6);
    padding: var(--space-4) var(--space-3) var(--space-6);
  }

  /* The room at the end is the work's own: under both, it would push the page
     beside it up behind the bar at the end of a long step. */
  .maker__work {
    min-width: 0;
    max-width: 58rem;
    padding-bottom: var(--space-10);
  }

  /* A phone has room for one thing: the page, on its own step. */
  .maker:not([data-step='page']) .maker__beside {
    display: none;
  }

  .maker__beside {
    min-width: 0;
    height: 100%;
  }

  /* The page itself, as wide as the phone, and close under what is written. */
  @media (--below-md) {
    .maker[data-step='page'] .maker__work {
      padding-bottom: 0;
    }

    .maker__beside {
      margin-inline: calc(-1 * var(--space-3));
    }
  }

  .maker :is(a, button):focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* The menu is drawn outside this component, at the end of the page. */
  @media (--breakpoint-md) {
    :global(.row-actions-menu .maker-menu-turn) {
      display: none;
    }
  }

  /* The line under the name says "Live" already, and the name needs the room. */
  @media (--below-md) {
    .maker__saved,
    .maker__done,
    .maker__turn {
      display: none;
    }

    .maker__wide {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    .maker__short {
      display: inline;
    }

    .maker__publish {
      padding-inline: var(--space-3);
    }
  }

  @media (--breakpoint-xl) {
    .maker__look {
      display: inline-flex;
      gap: var(--space-2);
      align-items: center;
      width: auto;
      padding-inline: var(--space-3);
      color: var(--color-text);
      text-decoration: none;
    }

    .maker__see {
      display: inline;
      font-weight: var(--font-medium);
    }
  }

  @media (--breakpoint-lg) {
    .maker__top {
      --maker-side: var(--space-6);
    }

    .maker__note {
      padding-inline: var(--space-6);
    }

    .maker__body {
      padding: var(--space-6);
    }

    .maker:not([data-step='page']) .maker__beside {
      display: block;
    }

    .maker__body[data-beside] {
      align-items: stretch;
      grid-template-columns: minmax(0, 1fr) clamp(20rem, 31vw, 27rem);
      gap: var(--space-8);
    }

    /* On its own step the page is the work: what is written stands beside it. */
    .maker[data-step='page'] .maker__body[data-beside] {
      grid-template-columns: clamp(17rem, 24vw, 23rem) minmax(0, 1fr);
    }
  }
</style>
