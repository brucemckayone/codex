<!--
  @component Chooser

  The creator's own content, to choose practices from. It stands beside the
  path, so each one is seen to land; the same press takes it out again. Where a
  piece is already is said on it before it is pressed.

  @prop chooser   What was found (`chooser.svelte.ts`)
  @prop portal    This portal's id: it isn't said of a piece that it is "also" in here
  @prop stages    The path's stages
  @prop into      The stage pieces go into
  @prop instead   The piece that another is chosen for, or null
  @prop oninto    Another stage was picked
  @prop onpick    A piece was pressed
  @prop onupload  Files were picked
-->
<script lang="ts">
  import type { PortalDocStage, PortalPiece } from '@codex/shared-types';
  import { SEARCH_MAX_QUERY_LENGTH } from '@codex/validation/pure';
  import { Button } from '$lib/components/ui';
  import { CheckIcon, PlusIcon, SearchIcon, UploadIcon } from '$lib/components/ui/Icon';
  import { romanOf } from '$lib/for-you/portal-path';
  import type { Chooser } from '$lib/portal-maker/chooser.svelte';
  import { stageName } from '$lib/portal-maker/path-moves';
  import { hours } from '$lib/portals/hours';
  import { kindWord } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import PieceThumb from './PieceThumb.svelte';

  interface Props {
    chooser: Chooser;
    portal: string;
    stages: readonly PortalDocStage[];
    into: string;
    instead: string | null;
    oninto: (stage: string) => void;
    onpick: (piece: PortalPiece) => void;
    onupload: (files: File[]) => void;
  }
  const { chooser, portal, stages, into, instead, oninto, onpick, onupload }: Props = $props();

  const KINDS = [
    { kind: 'video', label: m.portal_maker_choose_videos },
    { kind: 'audio', label: m.portal_maker_choose_recordings },
    { kind: 'written', label: m.portal_maker_choose_articles },
  ] as const;

  const id = $props.id();
  let input: HTMLInputElement | undefined = $state();
  let search: HTMLInputElement | undefined = $state();

  const shown = $derived(chooser.found.filter((piece) => piece.id !== instead));

  export function focus(): void {
    search?.focus({ preventScroll: true });
  }

  function pickFiles(): void {
    const files = [...(input?.files ?? [])];
    if (input) input.value = '';
    if (files.length) onupload(files);
  }

  const holderOf = (piece: PortalPiece) =>
    stages.findIndex((s) => s.practices.some((p) => p.content === piece.id));
  const isHere = (piece: PortalPiece) => !instead && stages[holderOf(piece)]?.id === into;

  /** Where it is already, and what a press does then. */
  function where(piece: PortalPiece): string {
    const at = holderOf(piece);
    const holder = stages[at];
    if (holder) {
      const name = stageName(holder, at);
      if (instead) return m.portal_maker_choose_in_swap({ name });
      return holder.id === into
        ? m.portal_maker_choose_in_out({ name })
        : m.portal_maker_choose_in_here({ name });
    }
    const others = piece.inPortals.filter((other) => other.id !== portal);
    const [first] = others;
    if (!first) return '';
    return others.length === 1
      ? m.portal_maker_choose_also({ title: first.title })
      : m.portal_maker_choose_also_more({ title: first.title, count: others.length - 1 });
  }
  const what = (piece: PortalPiece) =>
    [
      kindWord(piece.kind),
      piece.minutes && hours(piece.minutes),
      !piece.published && m.portal_maker_choose_waits(),
    ]
      .filter(Boolean)
      .join(', ');

  const nothing = $derived.by(() => {
    if (chooser.words.trim())
      return m.portal_maker_choose_none_named({ words: chooser.words.trim() });
    return chooser.narrowed ? m.portal_maker_choose_none() : m.portal_maker_choose_empty();
  });
  const count = $derived(
    chooser.total === 1
      ? m.portal_maker_choose_count_one()
      : m.portal_maker_choose_count({ count: chooser.total })
  );
</script>

<div class="choose">
  {#if !instead}
    <div class="choose__into">
      <label for="{id}-into">{m.portal_maker_choose_into()}</label>
      <select id="{id}-into" value={into} onchange={(e) => oninto(e.currentTarget.value)}>
        {#each stages as stage, i (stage.id)}
          <option value={stage.id}>{romanOf(i + 1)}. {stageName(stage, i)}</option>
        {/each}
      </select>
    </div>
    <div class="choose__new">
      <Button variant="secondary" size="sm" class="path-press" onclick={() => input?.click()}>
        <UploadIcon size={16} />{m.portal_maker_choose_upload()}
      </Button>
      <p>{m.portal_maker_choose_upload_help()}</p>
      <!-- Its button is the control. This is only how files are asked for. -->
      <input
        bind:this={input}
        class="choose__file"
        type="file"
        accept="video/*,audio/*"
        multiple
        tabindex="-1"
        aria-hidden="true"
        onchange={pickFiles}
      />
    </div>
  {/if}

  <label class="choose__find">
    <SearchIcon size={18} />
    <input
      bind:this={search}
      type="search"
      maxlength={SEARCH_MAX_QUERY_LENGTH}
      placeholder={m.portal_maker_choose_find()}
      aria-label={m.portal_maker_choose_find()}
      value={chooser.words}
      oninput={(e) => chooser.find(e.currentTarget.value)}
    />
  </label>

  <div class="choose__which" role="group" aria-label={m.portal_maker_choose_which()}>
    <button
      type="button"
      aria-pressed={!chooser.kind}
      onclick={() => chooser.pickKind(null)}>{m.portal_maker_choose_all()}</button
    >
    {#each KINDS as { kind, label } (kind)}
      <button
        type="button"
        aria-pressed={chooser.kind === kind}
        onclick={() => chooser.pickKind(kind)}>{label()}</button
      >
    {/each}
    <button
      type="button"
      aria-pressed={chooser.unused}
      onclick={() => chooser.onlyUnused(!chooser.unused)}>{m.portal_maker_choose_unused()}</button
    >
  </div>

  <p class="choose__count" role="status">
    {#if chooser.step === 'reading' && !chooser.found.length}
      {m.portal_maker_choose_reading()}
    {:else if chooser.step !== 'failed' && shown.length}
      {count}
    {/if}
  </p>

  <ul data-reading={chooser.step === 'reading' ? '' : undefined}>
    {#each shown as piece (piece.id)}
      {@const here = isHere(piece)}
      {@const place = where(piece)}
      <li>
        <button
          type="button"
          class="choose__piece"
          aria-pressed={instead ? undefined : here}
          onclick={() => onpick(piece)}
        >
          <span class="choose__pic">
            <PieceThumb picture={piece.picture} kind={piece.kind} waits={!piece.published} small />
          </span>
          <span class="choose__words">
            <b>{piece.title}</b>
            <span>{what(piece)}</span>
            {#if place}<span class="choose__place">{place}</span>{/if}
          </span>
          {#if here}
            <span class="choose__tick"><CheckIcon size={18} /></span>
          {:else}
            <PlusIcon size={18} />
          {/if}
        </button>
      </li>
    {:else}
      {#if chooser.step === 'reading'}
        {#each { length: 6 }, n (n)}
          <li class="choose__waits" aria-hidden="true"><span></span><span></span></li>
        {/each}
      {:else if chooser.step === 'ready'}
        <li class="choose__nothing">{nothing}</li>
      {/if}
    {/each}
  </ul>

  {#if chooser.step === 'failed'}
    <div class="choose__failed" role="alert">
      <p>{m.portal_maker_choose_failed()}</p>
      <Button variant="secondary" size="sm" class="path-press" onclick={() => void chooser.again()}>
        {m.portal_maker_choose_again()}
      </Button>
    </div>
  {:else if chooser.more}
    <Button
      variant="secondary"
      size="sm"
      class="path-press"
      loading={chooser.step === 'reading'}
      onclick={() => void chooser.showMore()}
    >
      {m.portal_maker_choose_show({ count: chooser.more })}
    </Button>
  {/if}
</div>

<style>
  .choose {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    justify-items: start;
    gap: var(--space-4);
    color: var(--color-text);
  }

  .choose__into {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    max-width: 100%;
    color: var(--color-text-secondary);
  }

  .choose__into label {
    margin: 0;
  }

  select {
    min-width: 0;
    min-height: var(--space-11);
    padding-inline: var(--space-2);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background-color: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    text-overflow: ellipsis;
  }

  .choose__file {
    display: none;
  }

  p {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .choose__new {
    display: grid;
    justify-items: start;
    gap: var(--space-2);
  }

  .choose__find {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    padding-inline: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    color: var(--color-text-secondary);
  }

  .choose__find:focus-within {
    outline: var(--border-width-thick) solid var(--color-focus);
  }

  /* The ring is round the whole of it, the picture of a glass and all. */
  .choose__find input:focus-visible {
    outline: 0;
    box-shadow: none;
  }

  .choose__find input {
    flex: 1;
    min-width: 0;
    min-height: var(--space-11);
    border: 0;
    outline: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
  }

  .choose__which {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }

  .choose__which button {
    min-height: var(--space-10);
    padding-inline: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: var(--text-sm);
    cursor: pointer;
  }

  .choose__which button[aria-pressed='true'] {
    border-color: var(--color-text);
    background-color: var(--color-text);
    color: var(--color-background);
  }

  .choose__count:empty {
    display: none;
  }

  ul {
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
    transition: opacity var(--duration-fast) var(--ease-default);
  }

  ul[data-reading] {
    opacity: var(--opacity-70, 0.7);
  }

  li {
    border-top: var(--border-width) var(--border-style) var(--color-border);
  }

  .choose__piece {
    display: grid;
    grid-template-columns: var(--space-20) minmax(0, 1fr) var(--space-6);
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    padding: var(--space-2) 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .choose__piece:hover {
    background-color: var(--color-surface-secondary);
  }

  .choose__pic {
    height: var(--space-12);
  }

  .choose__words {
    display: grid;
    font-size: var(--text-sm);
    line-height: var(--leading-snug);
    color: var(--color-text-secondary);
  }

  .choose__words b {
    font-family: var(--font-heading);
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
    color: var(--color-text);
    overflow-wrap: anywhere;
  }

  .choose__words .choose__place {
    color: var(--color-text);
  }

  .choose__tick {
    display: grid;
    color: var(--color-interactive);
  }

  .choose__nothing {
    padding-block: var(--space-4);
    color: var(--color-text-secondary);
  }

  .choose__waits {
    display: grid;
    grid-template-columns: var(--space-20) minmax(0, 1fr);
    align-items: center;
    gap: var(--space-3);
    padding-block: var(--space-2);
  }

  .choose__waits span {
    height: var(--space-12);
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
  }

  .choose__waits span + span {
    width: 60%;
    height: var(--space-4);
  }

  .choose__failed {
    display: grid;
    justify-items: start;
    gap: var(--space-3);
  }

  :is(button, select):focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }
</style>
