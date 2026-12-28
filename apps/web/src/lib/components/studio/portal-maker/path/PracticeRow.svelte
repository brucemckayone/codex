<!--
  @component PracticeRow

  One practice in an open stage: its grip, its picture, its name, what it is,
  and whatever is to be known of it: that nobody can open it yet, that it was
  deleted, that it leaves the library, or how far it is on its way up.

  @prop kit       The path
  @prop stage     The stage it is in
  @prop i         That stage's place
  @prop content   The piece, by its id
  @prop k         Its place in the stage
  @prop tryIt     People can try 30 seconds of it
-->
<script lang="ts">
  import type { PortalDocStage } from '@codex/shared-types';
  import * as DropdownMenu from '$lib/components/ui/DropdownMenu';
  import { AlertTriangleIcon, GripVerticalIcon } from '$lib/components/ui/Icon';
  import RowActionsMenu from '$lib/components/studio/list-toolbar/RowActionsMenu.svelte';
  import { stageName } from '$lib/portal-maker/path-moves';
  import { hours } from '$lib/portals/hours';
  import { kindWord } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import { type PathKit, stepOfKey } from './kit';
  import PieceThumb from './PieceThumb.svelte';

  interface Props {
    kit: PathKit;
    stage: PortalDocStage;
    i: number;
    content: string;
    k: number;
    tryIt: boolean;
  }
  const { kit, stage, i, content, k, tryIt }: Props = $props();

  const spot = $derived({ stage: stage.id, content });
  const piece = $derived(kit.pieces.named[content]);
  const gone = $derived(!piece || piece.gone);
  /** It can't be sold here, so it isn't to be published for this either. */
  const left = $derived(!gone && piece?.left);
  const title = $derived(piece?.title ?? m.portal_maker_path_piece_lost());
  const name = $derived(stageName(stage, i));
  const coming = $derived(kit.pieces.comingOf(content));
  const publishing = $derived(kit.pieces.isPublishing(content));
  const trouble = $derived(kit.pieces.troubleOf(content));
  const canTry = $derived(!gone && piece?.published && piece.kind !== 'written');
  const carried = $derived(
    kit.carry.what?.content === content && kit.carry.what.stage === stage.id
  );
  const what = $derived(
    piece
      ? [kindWord(piece.kind), piece.minutes && hours(piece.minutes)].filter(Boolean).join(', ')
      : ''
  );

  function onkeydown(event: KeyboardEvent): void {
    const by = stepOfKey(event);
    if (!by) return;
    event.preventDefault();
    kit.step(spot, by);
  }
</script>

<li
  class="row"
  class:carried
  data-row={content}
  data-glide="row {stage.id} {content}"
  data-g="row"
>
  <button
    type="button"
    class="row__grip"
    data-grip="{stage.id} {content}"
    aria-label={m.portal_maker_path_piece_grip({ title })}
    onpointerdown={(event) => kit.carry.start(event, spot)}
    {onkeydown}
  >
    <GripVerticalIcon size={18} />
  </button>
  <span class="row__pic">
    <PieceThumb
      picture={piece?.picture ?? null}
      kind={piece?.kind ?? 'video'}
      waits={gone || !piece?.published}
      glide="thumb {stage.id} {content}"
    />
  </span>
  <div class="row__words">
    <b>{title}</b>
    <p>
      {#if what}<span>{what}</span>{/if}
      {#if tryIt && canTry}<span class="row__said">{m.portal_maker_path_tries()}</span>{/if}
      {#if !gone && piece?.leavesLibrary}
        <span class="row__said">{m.portal_maker_path_piece_leaves()}</span>
      {/if}
    </p>
    {#if coming}
      {#if coming.step === 'stopped'}
        <p class="row__warn" role="alert">
          <AlertTriangleIcon size={15} />
          {coming.message ?? m.portal_maker_path_piece_stopped()}
        </p>
      {:else}
        <p class="row__up">
          <progress max="100" value={coming.step === 'settling' ? undefined : coming.percent}
          ></progress>
          {coming.step === 'settling'
            ? m.portal_maker_path_piece_settling()
            : m.portal_maker_path_piece_sending({ percent: coming.percent })}
        </p>
      {/if}
    {:else if gone}
      <p class="row__warn">
        <AlertTriangleIcon size={15} />{m.portal_maker_path_piece_gone()}
      </p>
    {:else if left}
      <p class="row__warn">
        <AlertTriangleIcon size={15} />{m.portal_maker_path_piece_left()}
      </p>
    {:else if !piece?.published}
      <p class="row__warn">
        <AlertTriangleIcon size={15} />{m.portal_maker_path_piece_waits()}
      </p>
    {/if}
    {#if trouble !== undefined}
      <p class="row__warn" role="alert">{trouble ?? m.portal_maker_path_piece_unpublished()}</p>
    {/if}
  </div>
  {#if piece?.minutes}
    <span class="row__long" aria-hidden="true" style:--long={Math.min(1, piece.minutes / 45)}
    ></span>
  {/if}
  {#if !gone && !left && !piece?.published && !coming}
    <button
      type="button"
      class="row__publish"
      aria-label={m.portal_maker_path_piece_publish_label({ title })}
      disabled={publishing}
      onclick={() => kit.publish(content)}
    >
      {publishing
        ? m.portal_maker_path_piece_publishing()
        : m.portal_maker_path_piece_publish()}
    </button>
  {/if}
  <div class="row__more">
    <RowActionsMenu label={m.portal_maker_menu_label({ title })}>
      {#if k > 0 || i > 0}
        <DropdownMenu.Item onclick={() => kit.step(spot, -1)}>
          {m.portal_maker_path_up()}
        </DropdownMenu.Item>
      {/if}
      {#if k < stage.practices.length - 1 || i < kit.stages.length - 1}
        <DropdownMenu.Item onclick={() => kit.step(spot, 1)}>
          {m.portal_maker_path_down()}
        </DropdownMenu.Item>
      {/if}
      {#if canTry}
        <DropdownMenu.Item onclick={() => kit.moves.letTry(spot, !tryIt)}>
          <span class="path-menu-two">
            {tryIt ? m.portal_maker_path_try_off() : m.portal_maker_path_try_on()}
            {#if !tryIt}<small>{m.portal_maker_path_try_note()}</small>{/if}
          </span>
        </DropdownMenu.Item>
      {/if}
      <DropdownMenu.Item onclick={() => kit.swap(spot)}>
        {m.portal_maker_path_swap()}
      </DropdownMenu.Item>
      {#if kit.stages.length > 1}
        <DropdownMenu.Separator />
        <div class="path-menu-long">
          {#each kit.stages as other, at (other.id)}
            {#if other.id !== stage.id}
              <DropdownMenu.Item
                onclick={() =>
                  kit.moves.dropPiece(spot, { stage: other.id, gap: other.practices.length })}
              >
                {m.portal_maker_path_move_to({ name: stageName(other, at) })}
              </DropdownMenu.Item>
            {/if}
          {/each}
        </div>
      {/if}
      <DropdownMenu.Separator />
      <DropdownMenu.Item
        class="row-actions-danger"
        onclick={() => kit.moves.takePieceOut(spot)}
      >
        <span class="path-menu-two">
          {m.portal_maker_path_piece_out({ name })}
          <small>{kit.inside ? m.portal_maker_path_kept() : m.portal_maker_path_stays()}</small>
        </span>
      </DropdownMenu.Item>
    </RowActionsMenu>
  </div>
</li>

<style>
  .row {
    display: grid;
    grid-template-columns: var(--space-7) var(--space-16) minmax(0, 1fr) var(--space-10);
    align-items: center;
    column-gap: var(--space-2);
    padding-block: var(--space-2);
    border-top: var(--border-width) var(--border-style) var(--color-border);
    background-color: var(--color-background);
  }

  .row.carried {
    opacity: var(--opacity-30, 0.3);
  }

  .row__grip {
    scroll-margin-block: calc(var(--maker-top, 0px) + var(--space-4)) var(--space-10);
    display: grid;
    place-items: center;
    width: var(--space-10);
    height: var(--space-11);
    margin-inline-start: calc(-1 * var(--space-2));
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text-secondary);
    cursor: grab;
    /* The finger carries it, and the page stays. */
    touch-action: none;
  }

  .row__grip:hover {
    background-color: var(--color-surface-secondary);
    color: var(--color-text);
  }

  .row__pic {
    aspect-ratio: 3 / 2;
  }

  .row__words {
    min-width: 0;
  }

  .row__words b {
    display: block;
    font-family: var(--font-heading);
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
    line-height: var(--leading-snug);
    color: var(--color-text);
    overflow-wrap: anywhere;
  }

  .row__words p {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 var(--space-3);
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .row__words .row__said {
    color: var(--color-text);
  }

  .row__words .row__warn {
    flex-wrap: nowrap;
    align-items: baseline;
    gap: var(--space-1);
    color: var(--color-text);
  }

  .row__warn :global(svg) {
    flex: none;
    align-self: center;
    color: var(--color-warning);
  }

  .row__up {
    font-variant-numeric: tabular-nums;
  }

  progress {
    width: 8rem;
    height: var(--space-1);
    accent-color: var(--color-interactive);
  }

  .row__long {
    display: none;
  }

  .row__publish {
    grid-column: 3;
    justify-self: start;
    min-height: var(--space-11);
    margin-top: var(--space-1);
    padding-inline: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    border-radius: var(--radius-button, var(--radius-md));
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    cursor: pointer;
  }

  .row__publish:hover:not(:disabled) {
    background-color: var(--color-surface-secondary);
  }

  .row__more {
    grid-column: 4;
    grid-row: 1;
  }

  /* As large as a finger. */
  .row__more :global(.row-actions-trigger) {
    width: var(--space-10);
    height: var(--space-11);
  }

  button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  @container path (min-width: 34rem) {
    .row {
      grid-template-columns: var(--space-8) var(--space-20) minmax(0, 1fr) auto var(--space-10);
      column-gap: var(--space-3);
    }

    .row__publish {
      grid-column: 4;
      margin-top: 0;
    }

    .row__more {
      grid-column: 5;
    }
  }

  @container path (min-width: 46rem) {
    .row {
      grid-template-columns:
        var(--space-8) var(--space-20) minmax(0, 1fr) 7rem auto
        var(--space-10);
    }

    .row__long {
      display: block;
      grid-column: 4;
      width: calc(var(--long) * 100%);
      height: var(--space-1);
      border-radius: var(--radius-full);
      background-color: var(--color-border-strong);
    }

    .row__publish {
      grid-column: 5;
    }

    .row__more {
      grid-column: 6;
    }
  }
</style>
