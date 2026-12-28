<!--
  @component PartWords

  The boxes of one part of the page: the portal's own words for it, and what
  only this page asks there. Where the words are written on another step, it
  leads there.

  @prop maker  The portal being worked on
  @prop card   The page it uses
  @prop place  The part
  @prop ongo   Open the step its words are on, at this part
-->
<script lang="ts">
  import type { PortalDoc } from '@codex/shared-types';
  import type { PortalPageCard, PortalPageField } from '@codex/validation/pure';
  import { LIMIT, ROWS } from '$lib/portal-maker/limits';
  import type { Maker } from '$lib/portal-maker/maker.svelte';
  import { isOurs } from '$lib/portal-maker/ours';
  import { answer, questionOf } from '$lib/portal-maker/page-cards';
  import type { PagePlace } from '$lib/portal-maker/page-list';
  import { GUIDE } from '$lib/portal-maker/stage-pictures.svelte';
  import * as m from '$paraglide/messages';
  import StagePicture from '../path/StagePicture.svelte';
  import WordBox from '../WordBox.svelte';
  import PageQuestion from './PageQuestion.svelte';
  import WordRows from './WordRows.svelte';

  interface Props {
    maker: Maker;
    card: PortalPageCard;
    place: Pick<PagePlace, 'id' | 'fields' | 'asks' | 'step' | 'on'>;
    ongo: () => void;
  }
  const { maker, card, place, ongo }: Props = $props();

  const doc = $derived(maker.desk.doc);
  const holds = (field: PortalPageField) => place.fields.includes(field);
  const ours = (words: string) => isOurs(doc, words);
  const edit = (change: (doc: PortalDoc) => void, typing?: string) =>
    maker.desk.edit(change, typing);

  type Text = 'forYou' | 'needs';
  const write = (field: Text) => (words: string) =>
    edit((d) => {
      d[field] = words;
    }, field);
  const clear = (field: Text) => () =>
    edit((d) => {
      d[field] = '';
    });
  type OfGuide = 'name' | 'role' | 'words';
  const writeGuide = (field: OfGuide) => (words: string) =>
    edit((d) => {
      d.guide[field] = words;
    }, `guide.${field}`);
  const clearGuide = (field: OfGuide) => () =>
    edit((d) => {
      d.guide[field] = '';
    });

  const WHERE = {
    about: m.portal_maker_page_words_about,
    path: m.portal_maker_page_words_path,
    price: m.portal_maker_page_words_price,
  };
  const where = $derived(place.step ? WHERE[place.step as keyof typeof WHERE]?.() : '');
  const guideName = $derived(doc.guide.name.trim() || m.portal_maker_page_guide_somebody());
</script>

{#snippet asks()}
  {#each place.asks as key (key)}
    {@const question = questionOf(card, key)}
    {#if question}
      <PageQuestion
        {card}
        {question}
        {doc}
        onanswer={(value, typing) =>
          edit((d) => answer(d, card, key, value), typing ? `${card.id}.${key}` : undefined)}
      />
    {/if}
  {/each}
{/snippet}

<div class="words-of">
  {#if place.on === false}<p>{m.portal_maker_page_off()}</p>{/if}
  {#if where}
    <p>
      {where}
      <button type="button" onclick={ongo}>{m.portal_maker_page_words_open()}</button>
    </p>
  {/if}

  {#if holds('forYou')}
    <!-- The page's own two ways of saying it, so its boxes say which is which. -->
    <WordBox
      label={m.portal_maker_page_for_you()}
      ask={m.portal_maker_page_for_you_ask()}
      help={m.portal_maker_page_for_you_help()}
      value={doc.forYou}
      limit={LIMIT.forYou}
      lines
      ours={ours(doc.forYou)}
      onwrite={write('forYou')}
      onclear={clear('forYou')}
    />
  {/if}
  {#if place.id !== 'guide'}{@render asks()}{/if}
  {#if holds('after')}
    <div role="group" aria-label={m.portal_maker_page_after()}>
      <p class="words-of__label">{m.portal_maker_page_after()}</p>
      <WordRows
        rows={doc.after.map((text) => ({ text }))}
        fields={[
          {
            key: 'text',
            label: m.portal_maker_page_after(),
            ask: m.portal_maker_page_after_ask(),
            limit: LIMIT.after,
          },
        ]}
        most={ROWS.after}
        nameFor={(n) => m.portal_maker_page_line_n({ n })}
        add={m.portal_maker_page_after_add()}
        isOurs={ours}
        onwrite={(rows, typing) =>
          edit((d) => {
            d.after = rows.map(({ text }) => text);
          }, typing && `after.${typing}`)}
      />
    </div>
  {/if}
  {#if holds('needs')}
    <WordBox
      label={m.portal_maker_page_needs()}
      ask={m.portal_maker_page_needs_ask()}
      value={doc.needs}
      limit={LIMIT.needs}
      ours={ours(doc.needs)}
      onwrite={write('needs')}
      onclear={clear('needs')}
    />
  {/if}
  {#if holds('guide')}
    <WordBox
      label={m.portal_maker_page_guide_name()}
      value={doc.guide.name}
      limit={LIMIT.guideName}
      ours={ours(doc.guide.name)}
      onwrite={writeGuide('name')}
      onclear={clearGuide('name')}
    />
    <WordBox
      label={m.portal_maker_page_guide_role()}
      value={doc.guide.role}
      limit={LIMIT.guideRole}
      ours={ours(doc.guide.role)}
      onwrite={writeGuide('role')}
      onclear={clearGuide('role')}
    />
    <WordBox
      label={m.portal_maker_page_guide_words()}
      ask={m.portal_maker_page_guide_words_ask()}
      value={doc.guide.words}
      limit={LIMIT.guideWords}
      ours={ours(doc.guide.words)}
      onwrite={writeGuide('words')}
      onclear={clearGuide('words')}
    />
  {/if}
  {#if place.id === 'guide'}{@render asks()}{/if}
  {#if holds('guidePicture')}
    <div class="words-of__picture" role="group" aria-label={m.portal_maker_page_guide_picture()}>
      <p class="words-of__label">{m.portal_maker_page_guide_picture()}</p>
      <StagePicture
        name={guideName}
        address={maker.addressOf(doc.guide.picture)}
        sending={maker.stagePictures.isSending(GUIDE)}
        trouble={maker.stagePictures.troubleOf(GUIDE)}
        onchoose={(file) => void maker.stagePictures.choose(GUIDE, file)}
        onoff={() => maker.stagePictures.takeOff(GUIDE)}
      />
    </div>
  {/if}
  {#if holds('voices')}
    <WordRows
      rows={doc.voices}
      fields={[
        {
          key: 'text',
          label: m.portal_maker_page_voice(),
          ask: m.portal_maker_page_voice_ask(),
          limit: LIMIT.voice,
        },
        { key: 'by', label: m.portal_maker_page_voice_by(), limit: LIMIT.voiceBy },
      ]}
      most={ROWS.voices}
      nameFor={(n) => m.portal_maker_page_voice_n({ n })}
      add={m.portal_maker_page_voice_add()}
      isOurs={ours}
      onwrite={(rows, typing) =>
        edit((d) => {
          d.voices = rows;
        }, typing && `voices.${typing}`)}
    />
  {/if}
  {#if holds('faq')}
    <WordRows
      rows={doc.faq}
      fields={[
        { key: 'question', label: m.portal_maker_page_question(), limit: LIMIT.question },
        { key: 'answer', label: m.portal_maker_page_answer(), limit: LIMIT.answer, lines: true },
      ]}
      most={ROWS.faq}
      nameFor={(n) => m.portal_maker_page_question_n({ n })}
      add={m.portal_maker_page_question_add()}
      isOurs={ours}
      onwrite={(rows, typing) =>
        edit((d) => {
          d.faq = rows;
        }, typing && `faq.${typing}`)}
    />
  {/if}
</div>

<style>
  .words-of {
    display: grid;
    gap: var(--space-5);
  }

  p {
    margin: 0;
    color: var(--color-text-secondary);
  }

  .words-of__label {
    margin-bottom: var(--space-1);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-text);
  }

  .words-of__picture {
    max-width: 16rem;
  }

  p button {
    min-height: var(--space-11);
    margin-block: calc(-1 * var(--space-3));
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-weight: var(--font-medium);
    text-decoration: underline;
    text-underline-offset: 0.2em;
    cursor: pointer;
  }

  p button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }
</style>
