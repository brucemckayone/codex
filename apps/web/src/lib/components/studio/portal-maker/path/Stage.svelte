<!--
  @component Stage

  One stage of the path. Folded, its practices are a strip in which each is as
  wide as it is long, so a heavy stage is seen at once. Open, the same pictures
  are rows with their names, and the stage's own picture and words are there.

  Its number is its grip: drag it, or use the arrow keys on it.

  @prop kit    The path
  @prop stage  The stage
  @prop i      Its place, from 0
-->
<script lang="ts">
  import type { PortalDocStage } from '@codex/shared-types';
  import { Button } from '$lib/components/ui';
  import * as DropdownMenu from '$lib/components/ui/DropdownMenu';
  import { ChevronDownIcon, GripVerticalIcon, PlusIcon } from '$lib/components/ui/Icon';
  import RowActionsMenu from '$lib/components/studio/list-toolbar/RowActionsMenu.svelte';
  import { romanOf } from '$lib/for-you/portal-path';
  import { LIMIT } from '$lib/portal-maker/limits';
  import { drawnTo, minutesIn } from '$lib/portal-maker/path';
  import { type StageWords, stageName } from '$lib/portal-maker/path-moves';
  import { hours } from '$lib/portals/hours';
  import { kindWord } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import WordBox from '../WordBox.svelte';
  import ComingRow from './ComingRow.svelte';
  import { type PathKit, stepOfKey } from './kit';
  import PieceThumb from './PieceThumb.svelte';
  import PracticeRow from './PracticeRow.svelte';
  import StagePicture from './StagePicture.svelte';

  interface Props {
    kit: PathKit;
    stage: PortalDocStage;
    i: number;
    onsee: () => void;
  }
  const { kit, stage, i, onsee }: Props = $props();

  const id = $derived(stage.id);
  const open = $derived(kit.isOpen(id));
  const name = $derived(stageName(stage, i));
  const n = $derived(romanOf(i + 1));
  const minutes = $derived(minutesIn(stage, kit.pieces.named));
  const drawn = $derived(drawnTo(stage, kit.pieces.named, kit.longest));
  const waiting = $derived(kit.pieces.waitingIn(id));
  const carried = $derived(kit.carry.what?.stage === id && !kit.carry.what.content);
  const into = $derived(kit.carry.to?.stage === id);

  let nameBox: ReturnType<typeof WordBox> | undefined = $state();
  let glossBox: ReturnType<typeof WordBox> | undefined = $state();

  export function focus(): void {
    nameBox?.focus();
  }

  const write = (field: StageWords) => (words: string) => kit.moves.write(id, field, words);

  function onkeydown(event: KeyboardEvent): void {
    const by = stepOfKey(event);
    if (!by) return;
    event.preventDefault();
    kit.shift(id, by);
  }
  function pieceWords(content: string): string {
    const piece = kit.pieces.named[content];
    if (!piece) return m.portal_maker_path_piece_lost();
    const what = [kindWord(piece.kind), piece.minutes && hours(piece.minutes)]
      .filter(Boolean)
      .join(', ');
    return m.portal_maker_path_piece({ title: piece.title, what });
  }
</script>

<li
  class="stage"
  class:carried
  class:into
  data-stage={id}
  data-open={open ? '' : undefined}
  data-glide="stage {id}"
  onfocusin={onsee}
>
  <div class="stage__top" data-glide="top {id}" data-g="top">
    <button
      type="button"
      class="stage__grip"
      data-grip={id}
      aria-label={m.portal_maker_path_stage_grip({ n: i + 1, name })}
      onpointerdown={(event) => kit.carry.start(event, { stage: id, content: null })}
      {onkeydown}
    >
      <b>{n}</b><GripVerticalIcon size={16} />
    </button>
    <div class="stage__words">
      <WordBox
        bind:this={nameBox}
        size="stage"
        quiet
        label={m.portal_maker_path_name({ n: i + 1 })}
        ask={m.portal_maker_path_name_ask({ n })}
        value={stage.name}
        limit={LIMIT.stage}
        onwrite={write('name')}
        onenter={() => glossBox?.focus()}
      />
      <WordBox
        bind:this={glossBox}
        size="gloss"
        quiet
        label={m.portal_maker_path_gloss({ name })}
        ask={m.portal_maker_path_gloss_ask()}
        value={stage.gloss}
        limit={LIMIT.gloss}
        onwrite={write('gloss')}
      />
    </div>
    <p class="stage__long">{minutes ? hours(minutes) : ''}</p>
    <div class="stage__more">
      <RowActionsMenu label={m.portal_maker_menu_label({ title: name })}>
        {#if i > 0}
          <DropdownMenu.Item onclick={() => kit.shift(id, -1)}>
            {m.portal_maker_path_up()}
          </DropdownMenu.Item>
        {/if}
        {#if i < kit.stages.length - 1}
          <DropdownMenu.Item onclick={() => kit.shift(id, 1)}>
            {m.portal_maker_path_down()}
          </DropdownMenu.Item>
        {/if}
        <DropdownMenu.Item onclick={() => kit.addAfter(id)}>
          {m.portal_maker_path_after()}
        </DropdownMenu.Item>
        <DropdownMenu.Separator />
        <DropdownMenu.Item
          class="row-actions-danger"
          onclick={() => kit.moves.takeStageOut(id)}
        >
          <span class="path-menu-two">
            {m.portal_maker_path_stage_out()}
            {#if kit.inside && stage.practices.length}
              <small>{m.portal_maker_path_kept()}</small>
            {/if}
          </span>
        </DropdownMenu.Item>
      </RowActionsMenu>
    </div>
    <button
      type="button"
      class="stage__fold"
      data-fold={id}
      aria-expanded={open}
      aria-label={open ? m.portal_maker_path_fold({ name }) : m.portal_maker_path_open({ name })}
      onclick={() => kit.fold(id)}
    >
      <ChevronDownIcon size={20} />
    </button>
  </div>

  {#if open}
    <div class="stage__in">
      <div class="stage__own" data-glide="more {id}" data-g="more">
        <StagePicture
          {name}
          address={kit.addressOf(stage.picture)}
          sending={kit.pictures.isSending(id)}
          trouble={kit.pictures.troubleOf(id)}
          onchoose={(file) => void kit.pictures.choose(id, file)}
          onoff={() => kit.pictures.takeOff(id)}
        />
        <WordBox
          size="about"
          quiet
          lines
          label={m.portal_maker_path_about({ name })}
          ask={m.portal_maker_path_about_ask()}
          value={stage.about}
          limit={LIMIT.about}
          onwrite={write('about')}
        />
      </div>
      <ol class="stage__rows">
        {#each stage.practices as { content, tryIt }, k (content)}
          <PracticeRow {kit} {stage} {i} {content} {k} {tryIt} />
        {/each}
        {#each waiting as coming (coming.key)}
          <ComingRow {coming} onletgo={() => kit.pieces.letGo(coming.key)} />
        {/each}
      </ol>
      <div class="stage__foot" data-foot data-glide="foot {id}" data-g="foot">
        <Button
          variant="secondary"
          size="sm"
          class="path-press"
          data-choose={id}
          onclick={() => kit.choose(id)}
        >
          <PlusIcon size={16} />{m.portal_maker_path_more()}
        </Button>
      </div>
    </div>
  {:else if stage.practices.length}
    <div
      class="stage__strip"
      data-strip
      data-glide="strip {id}"
      data-g="strip"
      style:--share={drawn.share}
    >
      {#each stage.practices as { content }, k (content)}
        {@const piece = kit.pieces.named[content]}
        <button
          type="button"
          class="stage__piece"
          class:carried={kit.carry.what?.content === content}
          data-piece={content}
          style:flex-grow={drawn.parts[k]}
          aria-label={pieceWords(content)}
          onpointerdown={(event) => {
            // A finger on the strip moves the page. The rows inside have grips for it.
            if (event.pointerType !== 'touch') kit.carry.start(event, { stage: id, content });
          }}
          onclick={() => {
            if (!kit.carry.justNow) kit.fold(id);
          }}
        >
          <span class="stage__pic">
            <PieceThumb
              picture={piece?.picture ?? null}
              kind={piece?.kind ?? 'video'}
              waits={!piece?.published || piece.gone}
              glide="thumb {id} {content}"
            />
          </span>
          {#if piece?.minutes}
            <span class="stage__min">{piece.minutes}<i>&nbsp;min</i></span>
          {/if}
        </button>
      {/each}
    </div>
  {:else}
    <div class="stage__none" data-strip data-glide="strip {id}" data-g="strip">
      <Button
        variant="secondary"
        size="sm"
        class="path-press"
        data-choose={id}
        onclick={() => kit.choose(id)}>
        <PlusIcon size={16} />{m.portal_maker_path_choose()}
      </Button>
      <span>{m.portal_maker_path_nothing()}</span>
    </div>
  {/if}
</li>

<style>
  .stage {
    position: relative;
    /* Clear of the bar, when a key or a press on the page brings it up. */
    scroll-margin-top: calc(var(--maker-top, 0px) + var(--space-2));
    padding-block: var(--space-3);
  }

  .stage.carried,
  .stage__piece.carried {
    opacity: var(--opacity-30, 0.3);
  }

  .stage__top {
    display: grid;
    grid-template-columns: var(--space-9) minmax(0, 1fr) var(--space-10) var(--space-10);
    align-items: start;
    column-gap: var(--space-1);
  }

  /* It lies on the line that joins the stages, and covers it. */
  .stage__grip {
    scroll-margin-block: calc(var(--maker-top, 0px) + var(--space-4)) var(--space-10);
    position: relative;
    z-index: 1;
    display: grid;
    place-items: center;
    width: var(--space-9);
    height: var(--space-11);
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    background-color: var(--color-background);
    color: var(--color-text);
    cursor: grab;
    touch-action: none;
  }

  .stage__grip b {
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    font-weight: var(--font-semibold);
  }

  .stage__grip :global(svg) {
    position: absolute;
    opacity: 0;
  }

  .stage__grip:is(:hover, :focus-visible) b {
    opacity: 0;
  }

  .stage__grip:is(:hover, :focus-visible) :global(svg) {
    opacity: 1;
  }

  .stage.into .stage__grip b {
    color: var(--color-interactive);
  }

  .stage__words {
    min-width: 0;
  }

  .stage__long {
    grid-column: 2;
    grid-row: 2;
    margin: 0;
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
    white-space: nowrap;
  }

  .stage__more,
  .stage__fold {
    grid-row: 1;
  }

  .stage__more {
    grid-column: 3;
    display: grid;
    align-items: center;
    height: var(--space-11);
  }

  .stage__more :global(.row-actions-trigger) {
    width: var(--space-10);
    height: var(--space-11);
  }

  .stage__fold {
    grid-column: 4;
    display: grid;
    place-items: center;
    width: var(--space-10);
    height: var(--space-11);
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text);
    cursor: pointer;
  }

  .stage__fold:hover {
    background-color: var(--color-surface-secondary);
  }

  .stage__fold :global(svg) {
    transition: transform var(--duration-normal) var(--ease-default);
  }

  .stage[data-open] .stage__fold :global(svg) {
    transform: rotate(180deg);
  }

  .stage__in {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-3);
    padding-top: var(--space-3);
    background-color: var(--color-background);
  }

  .stage__own {
    display: grid;
    grid-template-columns: 5.5rem minmax(0, 1fr);
    align-items: start;
    gap: var(--space-3);
    background-color: var(--color-background);
  }

  .stage__rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .stage__strip,
  .stage__none {
    display: flex;
    margin-top: var(--space-2);
    margin-inline-start: var(--space-11);
  }

  .stage__strip {
    gap: var(--space-0-5);
    width: calc((100% - var(--space-11)) * max(0.16, var(--share)));
  }

  .stage__none {
    align-items: center;
    gap: var(--space-3);
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .stage__piece {
    flex: 1 1 0;
    display: grid;
    gap: var(--space-0-5);
    min-width: var(--space-6);
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: var(--text-sm);
    text-align: start;
    cursor: pointer;
    container: piece / inline-size;
  }

  .stage__pic {
    --thumb-radius: var(--radius-sm);
    height: var(--space-12);
  }

  .stage__min {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .stage__min i {
    font-style: normal;
  }

  @container piece (max-width: 3.6rem) {
    .stage__min i {
      display: none;
    }
  }

  button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  @container path (min-width: 34rem) {
    .stage__top {
      grid-template-columns: var(--space-11) minmax(0, 1fr) auto var(--space-10) var(--space-10);
      column-gap: var(--space-3);
    }

    .stage__grip {
      width: var(--space-11);
    }

    .stage__long {
      grid-column: 3;
      grid-row: 1;
      line-height: var(--space-11);
    }

    .stage__more {
      grid-column: 4;
    }

    .stage__fold {
      grid-column: 5;
    }

    .stage__in {
      margin-inline-start: calc(var(--space-11) + var(--space-3));
    }

    .stage__own {
      grid-template-columns: 7.5rem minmax(0, 1fr);
      gap: var(--space-4);
    }

    .stage__strip,
    .stage__none {
      margin-inline-start: calc(var(--space-11) + var(--space-3));
    }

    .stage__strip {
      width: calc((100% - var(--space-11) - var(--space-3)) * max(0.1, var(--share)));
    }

    .stage__pic {
      height: var(--space-14);
    }
  }
</style>
