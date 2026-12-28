<!--
  @component WhatItIs

  The first step: what a portal is. Its name and its line, the picture that
  stands for it, a film to open with, where it is on the web, and how it looks
  in a search. Everything but its name may be left.

  Every change goes through the desk, so all of it can be undone, but for the
  address, which is no part of the draft (`AddressBox`).

  @prop desk     The draft
  @prop cover    What is happening to its picture
  @prop portal   What is known of it beside the draft
  @prop address  The kept cover's address, or null
  @prop before   What stands before the end of its web address
  @prop draws    This space's pages show a cover as drawings
-->
<script lang="ts">
  import type { PortalDoc } from '@codex/shared-types';
  import { coverEngravingAt, TODAY_PAGE } from '@codex/validation/pure';
  import MediaPickerDialog from '$lib/components/studio/media-library/MediaPickerDialog.svelte';
  import type { CoverWork } from '$lib/portal-maker/cover.svelte';
  import type { Desk } from '$lib/portal-maker/desk.svelte';
  import { LIMIT } from '$lib/portal-maker/limits';
  import { isOurs } from '$lib/portal-maker/ours';
  import * as m from '$paraglide/messages';
  import WordBox from '../WordBox.svelte';
  import AddressBox from './AddressBox.svelte';
  import HowItLooks from '../page/HowItLooks.svelte';
  import CoverBox from './CoverBox.svelte';
  import FirstPicture from './FirstPicture.svelte';

  interface Props {
    desk: Pick<Desk<PortalDoc>, 'doc' | 'edit'>;
    cover: CoverWork;
    portal: { slug: string; pageUp: boolean };
    address: string | null;
    before: string;
    draws: boolean;
    /** The page that draws it, by its id. */
    page: string;
    /** The address of an old page's first picture, while that waits. */
    first?: string | null;
    changeAddress: (slug: string) => Promise<{ ok: true } | { ok: false; message?: string }>;
    copyAddress: () => Promise<boolean>;
  }
  const { desk, cover, portal, address, before, draws, page, first = null, changeAddress, copyAddress }: Props =
    $props();

  const doc = $derived(desk.doc);
  const drawn = $derived(coverEngravingAt(address, doc.cover?.drawn));

  // Asked once: it must not shut on somebody who has just emptied it.
  // svelte-ignore state_referenced_locally
  const searchWritten = !!(desk.doc.searchWords.title || desk.doc.searchWords.line);

  let nameBox: ReturnType<typeof WordBox> | undefined = $state();
  let lineBox: ReturnType<typeof WordBox> | undefined = $state();

  /** The page beside it was pressed there. */
  export function focus(on: 'title' | 'line'): void {
    (on === 'title' ? nameBox : lineBox)?.focus();
  }
  let look: ReturnType<typeof HowItLooks> | undefined = $state();
  /** "Choose another" was pressed on the page's own step. */
  export function showLook(): void {
    look?.show();
  }

  const write = (field: 'title' | 'line') => (words: string) =>
    desk.edit((d) => {
      d[field] = words;
    }, field);
  const clear = (field: 'title' | 'line') => () =>
    desk.edit((d) => {
      d[field] = '';
    });
  const writeSearch = (field: 'title' | 'line') => (words: string) =>
    desk.edit((d) => {
      d.searchWords[field] = words;
    }, `searchWords.${field}`);
</script>

<div class="about">
  <section>
    <WordBox
      bind:this={nameBox}
      size="name"
      quiet
      label={m.portal_maker_about_name()}
      ask={m.portal_maker_about_name_ask()}
      value={doc.title}
      limit={LIMIT.title}
      ours={isOurs(doc, doc.title)}
      onwrite={write('title')}
      onclear={clear('title')}
    />
    <WordBox
      bind:this={lineBox}
      size="line"
      quiet
      label={m.portal_maker_about_line()}
      ask={m.portal_maker_about_line_ask()}
      help={m.portal_maker_about_line_help()}
      value={doc.line}
      limit={LIMIT.line}
      ours={isOurs(doc, doc.line)}
      onwrite={write('line')}
      onclear={clear('line')}
    />
  </section>

  <section>
    <h2>{m.portal_maker_about_cover()}</h2>
    <p>
      {m.portal_maker_about_cover_help()}
      {#if draws}{m.portal_maker_about_cover_drawn()}{/if}
    </p>
    <CoverBox work={cover} {address} {drawn} {draws} />
    {#if doc.firstPicture && first}
      <FirstPicture
        address={first}
        shown={page === TODAY_PAGE}
        cover={!!doc.cover}
        onuse={() => void cover.takeFirst()}
        onleave={() =>
          desk.edit((d) => {
            d.firstPicture = null;
          })}
      />
    {/if}
  </section>

  <section>
    <h2>{m.portal_maker_about_film()}</h2>
    <p>{m.portal_maker_about_film_help()}</p>
    <MediaPickerDialog
      value={doc.film}
      mediaTypes={['video']}
      ariaLabel={m.portal_maker_about_film()}
      onchange={(film) =>
        desk.edit((d) => {
          d.film = film;
        })}
    />
  </section>

  <HowItLooks bind:this={look} {doc} {page} edit={desk.edit} />

  <section>
    <h2>{m.portal_maker_about_address()}</h2>
    <AddressBox
      {before}
      slug={portal.slug}
      pageUp={portal.pageUp}
      change={changeAddress}
      oncopy={copyAddress}
    />
  </section>

  <details open={searchWritten}>
    <summary>{m.portal_maker_about_search()}</summary>
    <div class="search">
    <p>{m.portal_maker_about_search_help()}</p>
    <WordBox
      label={m.portal_maker_about_search_title()}
      ask={doc.title}
      value={doc.searchWords.title}
      limit={LIMIT.searchTitle}
      onwrite={writeSearch('title')}
    />
    <WordBox
      label={m.portal_maker_about_search_line()}
      ask={doc.line}
      value={doc.searchWords.line}
      limit={LIMIT.searchLine}
      onwrite={writeSearch('line')}
    />
    </div>
  </details>
</div>

<style>
  .about {
    display: grid;
    gap: var(--space-10);
    max-width: 44rem;
  }

  /* A grid on `details` doesn’t reach what is folded in it. */
  section,
  .search {
    display: grid;
    gap: var(--space-3);
  }

  /* With their class: the brand has a rule for headings as strong as `h2` alone. */
  .about :is(h2, summary) {
    margin: 0;
    /* What a section is for, said quietly: the portal's own words are the large ones. */
    font-family: var(--font-sans);
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
    color: var(--color-text);
  }

  summary {
    min-height: var(--space-11);
    align-content: center;
    cursor: pointer;
  }

  summary:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  p {
    margin: 0;
    max-width: 62ch;
    color: var(--color-text-secondary);
  }
</style>
