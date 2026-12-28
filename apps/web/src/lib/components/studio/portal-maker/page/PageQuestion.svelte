<!--
  @component PageQuestion

  Something only one page asks, drawn from what the list of pages says of it. No
  page and no question is named here.

  @prop card      The page that asks
  @prop question  What it asks
  @prop doc       The portal; its answer is kept under the page
  @prop onanswer  A new answer; `typing` while it is being typed
-->
<script lang="ts">
  import type { PortalChoice, PortalDoc } from '@codex/shared-types';
  import type { PortalPageCard, PortalPageQuestion } from '@codex/validation/pure';
  import MediaPickerDialog from '$lib/components/studio/media-library/MediaPickerDialog.svelte';
  import { LIMIT } from '$lib/portal-maker/limits';
  import { answerOf } from '$lib/portal-maker/page-cards';
  import { askOf } from '$lib/portal-maker/page-words';
  import * as m from '$paraglide/messages';
  import RoomySwitch from '../RoomySwitch.svelte';
  import WordBox from '../WordBox.svelte';
  import PictureChoice from './PictureChoice.svelte';
  import WordRows from './WordRows.svelte';

  interface Props {
    card: PortalPageCard;
    question: PortalPageQuestion;
    doc: PortalDoc;
    onanswer: (value: PortalChoice, typing?: boolean) => void;
  }
  const { card, question, doc, onanswer }: Props = $props();

  const id = $props.id();
  const words = $derived(askOf(card, question.key));
  const label = $derived(words.label());
  /** What each option looks like, where the page has pictures of them. */
  const STILLS = import.meta.glob<string>('./stills/*.webp', {
    eager: true,
    query: '?url',
    import: 'default',
  });
  const stillOf = (option: string) => STILLS[`./stills/${card.id}-${option}.webp`];
  /** More than a line or two is said in lines of its own. */
  const LONG = 200;
</script>

{#if question.kind === 'choice'}
  {@const now = answerOf(doc, card, question)}
  <!-- What it starts as is one of them, though some lists leave it out. -->
  {@const options = [...new Set([question.start, ...question.options])]}
  {@const pictured = options.every(stillOf)}
  <fieldset>
    <legend>{label}</legend>
    <div class={pictured ? 'ask__pictures' : 'ask__options'}>
      {#each options as option (option)}
        {@const said = words.options?.[option]?.() ?? option}
        {#if pictured}
          <PictureChoice
            name={id}
            value={option}
            checked={option === now}
            picture={{ src: stillOf(option), width: 320, height: 320 }}
            onchoose={() => onanswer(option)}
          >
            {said}
          </PictureChoice>
        {:else}
          <label>
            <input
              type="radio"
              name={id}
              value={option}
              checked={option === now}
              onchange={() => onanswer(option)}
            />
            {said}
          </label>
        {/if}
      {/each}
    </div>
  </fieldset>
{:else if question.kind === 'switch'}
  <div class="ask__switch">
    <span {id}>{label}</span>
    <RoomySwitch
      checked={answerOf(doc, card, question)}
      aria-labelledby={id}
      onCheckedChange={(on) => onanswer(on)}
    />
  </div>
{:else if question.kind === 'text'}
  <WordBox
    {label}
    ask={words.ask?.()}
    limit={question.limit}
    lines={question.limit > LONG}
    value={answerOf(doc, card, question)}
    onwrite={(text) => onanswer(text, true)}
  />
{:else if question.kind === 'lines'}
  <div role="group" aria-labelledby={id}>
    <p class="ask__label" {id}>{label}</p>
    <WordRows
      rows={answerOf(doc, card, question).map((text) => ({ text }))}
      fields={[{ key: 'text', label, ask: words.ask?.(), limit: question.limit ?? LIMIT.listed }]}
      most={question.most}
      nameFor={(n) => m.portal_maker_page_line_n({ n })}
      add={m.portal_maker_page_line_add()}
      onwrite={(rows, typing) => onanswer(rows.map(({ text }) => text), !!typing)}
    />
  </div>
{:else if question.kind === 'rows'}
  <div role="group" aria-labelledby={id}>
    <p class="ask__label" {id}>{label}</p>
    <WordRows
      rows={answerOf(doc, card, question)}
      fields={[
        { key: 'title', label: m.portal_maker_page_row_title(), limit: question.limit.title },
        { key: 'line', label: m.portal_maker_page_row_line(), limit: question.limit.line },
      ]}
      most={question.most}
      nameFor={(n) => m.portal_maker_page_line_n({ n })}
      add={m.portal_maker_page_line_add()}
      onwrite={(rows, typing) => onanswer(rows, !!typing)}
    />
  </div>
{:else if question.kind === 'film'}
  <div role="group" aria-labelledby={id}>
    <p class="ask__label" {id}>{label}</p>
    <MediaPickerDialog
      value={answerOf(doc, card, question)}
      mediaTypes={['video']}
      ariaLabel={label}
      onchange={(film) => onanswer(film)}
    />
  </div>
{/if}

<style>
  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend,
  .ask__label {
    margin: 0 0 var(--space-1);
    padding: 0;
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-text);
  }

  .ask__pictures {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 11rem));
    gap: var(--space-4);
    padding-top: var(--space-2);
    font-size: var(--text-sm);
  }

  .ask__options {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--space-5);
  }

  .ask__options label {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--space-11);
    color: var(--color-text);
    cursor: pointer;
  }

  .ask__options input {
    width: var(--space-4);
    height: var(--space-4);
    margin: 0;
    accent-color: var(--color-interactive);
  }

  .ask__options input:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .ask__switch {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    min-height: var(--space-11);
    color: var(--color-text);
  }

  @media (--below-md) {
    .ask__pictures {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
