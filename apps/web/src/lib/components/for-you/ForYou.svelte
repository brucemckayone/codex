<!--
  @component ForYou

  For you: the Home's first page, for someone inside (Org Home epic 5,
  Codex-4mxee.5). The org's address draws it in place of the landing for
  anyone who follows, bought or is a member (`+page.svelte`).

  Two halves, in this order in the page (so a keyboard and a screen reader
  meet them in it too; prototype H, round 8 "halves", decided 2026-11-28):
  - THEIRS first: the welcome, Continue, Your portal, New since.
  - THEN THE ORG'S: Picked, Explore by topic, Also in the library, Portals to
    start, under "From <org>".
-->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import type { ForYouData } from '$lib/for-you/types';

  interface Props {
    /** The load's For you branch. */
    data: ForYouData;
    org: { id: string; slug: string; name: string };
    user: { name: string | null } | null;
  }

  const { org, user }: Props = $props();

  /** The welcome says a first name, as a person says it. */
  const firstName = $derived(user?.name?.trim().split(/\s+/)[0] ?? '');
  const orgTitleId = $props.id();
</script>

<svelte:head>
  <title>{m.for_you_page_title({ org: org.name })}</title>
</svelte:head>

<div class="for-you">
  <div class="for-you__half" data-half="yours">
    <header class="for-you__welcome">
      <h1 class="for-you__hi">
        {firstName ? m.for_you_welcome_back({ name: firstName }) : m.for_you_welcome()}
      </h1>
    </header>
  </div>

  <section class="for-you__half" data-half="org" aria-labelledby={orgTitleId}>
    <header class="for-you__org">
      <h2 class="for-you__org-title" id={orgTitleId}>
        {m.for_you_half_org({ org: org.name })}
      </h2>
      <p class="for-you__org-line">{m.for_you_half_org_line({ org: org.name })}</p>
    </header>
  </section>
</div>

<style>
  /* The frame's page column, as Explore draws it. */
  .for-you {
    width: 100%;
    max-width: var(--container-max);
    margin-inline: auto;
    padding: var(--space-8) var(--space-8) var(--space-16);
    display: flex;
    flex-direction: column;
    gap: var(--space-12);
  }

  .for-you__half {
    display: flex;
    flex-direction: column;
    gap: var(--space-10);
    min-inline-size: 0;
  }

  .for-you__hi {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-3xl);
    line-height: var(--leading-tight);
    color: var(--color-heading);
    overflow-wrap: anywhere;
    text-wrap: balance;
  }

  .for-you__org {
    display: grid;
    gap: var(--space-1);
  }

  .for-you__org-title {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    color: var(--color-heading);
    overflow-wrap: anywhere;
  }

  .for-you__org-line {
    margin: 0;
    color: var(--color-text-secondary);
    text-wrap: pretty;
  }

  @media (--below-md) {
    .for-you {
      padding: var(--space-6) var(--space-4) var(--space-12);
      gap: var(--space-10);
    }

    .for-you__hi {
      font-size: var(--text-2xl);
    }
  }
</style>
