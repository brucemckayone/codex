<!--
  @component YouPage

  You (Codex-4mxee.10.5; prototype H, kit/app.js `viewYou`), for someone
  inside: who you are here, and your settings. The sidebar's foot and the
  phone's top avatar open it. In H's order and words:

  - You: your initial (or picture) and name, "Signed in with your
    Revelations account" (the account's own pages are one tap away there).
  - Your place at <org>: You follow, You own…, You are a member, each
    ticked or not; a rung not yet yours says what it opens, and the
    membership's carries See membership.
  - Settings: Email me when new work lands, Dark theme (the whole row flips
    it, H round 9), Add <org> to your home screen (How), the Studio for the
    team (the phone's only way there), Sign out.

  Wide (from 1280) the place and the settings sit side by side (H fy.css).
  A failed read keeps its box and says so; it never shows a wrong rung.
-->
<script lang="ts">
  import { page } from '$app/state';
  import {
    BellIcon,
    CheckIcon,
    LayoutDashboardIcon,
    LogOutIcon,
    MoonIcon,
    SmartphoneIcon,
    SunIcon,
  } from '$lib/components/ui/Icon';
  import Switch from '$lib/components/ui/Switch/Switch.svelte';
  import { toast } from '$lib/components/ui/Toast';
  import { themeState, toggleTheme } from '$lib/theme.svelte';
  import type { LayoutUser } from '$lib/types';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { submitFormPost } from '$lib/utils/navigation';
  import { useStudioAccess } from '$lib/utils/studio-access.svelte';
  import { buildPlatformUrl } from '$lib/utils/subdomain';
  import { installLine, rungsOf, type YouPageData } from '$lib/you/place';
  import * as m from '$paraglide/messages';

  interface Props {
    data: YouPageData;
    user: LayoutUser;
    orgName: string;
    /** The org's logo serves as its home-screen icon (else the platform's). */
    ownIcon: boolean;
  }

  const { data, user, orgName, ownIcon }: Props = $props();

  const uid = $props.id();
  const initial = $derived((Array.from(user.name.trim())[0] ?? '').toUpperCase());
  const rungs = $derived(data.place.ok ? rungsOf(data.place.value, orgName) : []);

  // "Signed in with your Revelations account.": the account's words a link.
  const MARK = '\u0000';
  const signedIn = $derived(m.you_signed_in({ account: MARK }).split(MARK));
  const accountHref = $derived(buildPlatformUrl(page.url, '/account'));

  const dark = $derived(themeState.theme === 'dark');
  function setDark(next: boolean) {
    if (next !== dark) toggleTheme();
  }

  const studio = useStudioAccess(() => ({ user, url: page.url }));
</script>

<div class="you-page">
  <div class="you">
    <header class="you__id">
      <span class="you__me" aria-hidden="true">
        {#if user.image}
          <img src={getThumbnailUrl(user.image, 'sm')} alt="" />
        {:else}
          {initial}
        {/if}
      </span>
      <div class="you__who">
        <h1 class="you__name">{user.name}</h1>
        <p class="you__quiet">
          {signedIn[0]}<a class="you__link" href={accountHref}>{m.you_account_link()}</a>{signedIn[1] ?? ''}
        </p>
      </div>
    </header>

    <h2 class="you__h you__h--place" id="{uid}-place">{m.you_place({ org: orgName })}</h2>
    {#if data.place.ok}
      <ol class="you__rungs" aria-labelledby="{uid}-place">
        {#each rungs as rung (rung.id)}
          <li class="you__rung" data-rung={rung.id} data-on={rung.on ? '' : undefined}>
            <span class="you__mark" aria-hidden="true">
              {#if rung.on}<CheckIcon size={16} />{/if}
            </span>
            <div class="you__words">
              <b class="you__head">{rung.head}</b>
              <p class="you__quiet">{rung.text}</p>
            </div>
            {#if rung.offer}
              <a class="you__btn" href="/pricing">{m.you_see_membership()}</a>
            {/if}
          </li>
        {/each}
      </ol>
    {:else}
      <p class="you__failed" role="status">{m.you_place_failed()}</p>
    {/if}

    <h2 class="you__h you__h--settings" id="{uid}-settings">{m.you_settings()}</h2>
    <ul class="you__rows" aria-labelledby="{uid}-settings">
      <li class="you__row" data-row="email">
        <label class="you__row-words" for="{uid}-email">
          <BellIcon />
          <span class="you__words">
            <b class="you__head" id="{uid}-email-h">{m.you_email()}</b>
            <span class="you__quiet">{m.you_email_line()}</span>
          </span>
        </label>
        <Switch id="{uid}-email" checked disabled aria-labelledby="{uid}-email-h" />
      </li>
      <li class="you__row" data-row="theme">
        <label class="you__row-words" for="{uid}-theme">
          {#if dark}<SunIcon />{:else}<MoonIcon />{/if}
          <span class="you__words">
            <b class="you__head" id="{uid}-theme-h">{m.you_theme_dark()}</b>
          </span>
        </label>
        <Switch
          id="{uid}-theme"
          checked={dark}
          onCheckedChange={setDark}
          aria-labelledby="{uid}-theme-h"
        />
      </li>
      <li class="you__row" data-row="install">
        <span class="you__row-words">
          <SmartphoneIcon />
          <span class="you__words">
            <b class="you__head">{m.you_install({ org: orgName })}</b>
            <span class="you__quiet">{installLine(orgName, ownIcon)}</span>
          </span>
        </span>
        <button type="button" class="you__more" onclick={() => toast.info(m.you_install_toast())}>
          {m.you_install_how()}
        </button>
      </li>
      {#if studio.canAccessStudio}
        <li class="you__row" data-row="studio">
          <span class="you__row-words">
            <LayoutDashboardIcon />
            <span class="you__words"><b class="you__head">{m.nav_studio()}</b></span>
          </span>
          <a class="you__more" href={studio.studioHref}>{m.you_studio_open()}</a>
        </li>
      {/if}
      <li class="you__row" data-row="signout">
        <span class="you__row-words">
          <LogOutIcon />
          <span class="you__words"><b class="you__head">{m.you_sign_out()}</b></span>
        </span>
        <button type="button" class="you__more" onclick={() => submitFormPost('/logout')}>
          {m.you_sign_out()}
        </button>
      </li>
    </ul>
  </div>
</div>

<style>
  /* The frame's page column, as For you's and Portals'. */
  .you-page {
    width: 100%;
    max-width: var(--container-max);
    margin-inline: auto;
    padding: var(--space-8) var(--space-8) var(--space-16);
  }

  @media (--below-md) {
    .you-page {
      padding-inline: var(--space-4);
      padding-block-start: var(--space-6);
    }
  }

  /* H `ap-you`: one column a phone wide; side by side from 1280. */
  .you {
    display: grid;
    gap: var(--space-5);
    max-inline-size: 40rem;
    min-inline-size: 0;
  }

  @media (--breakpoint-xl) {
    .you {
      max-inline-size: none;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: var(--space-10);
      align-items: start;
    }

    /* H's wide grid leaves an empty row under you (its note's): the gap twice. */
    .you__id {
      grid-column: 1 / -1;
      margin-block-end: var(--space-5);
    }

    .you__h--place {
      grid-area: 2 / 1;
    }

    .you__rungs,
    .you__failed {
      grid-area: 3 / 1;
    }

    .you__h--settings {
      grid-area: 2 / 2;
    }

    .you__rows {
      grid-area: 3 / 2;
    }
  }

  /* H `ap-id`: the initial large, the name beside it. */
  .you__id {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    min-inline-size: 0;
  }

  .you__me {
    display: grid;
    place-items: center;
    flex: none;
    inline-size: var(--space-16);
    block-size: var(--space-16);
    overflow: hidden;
    border-radius: var(--radius-full);
    background: var(--color-interactive-subtle);
    color: var(--color-link);
    font-size: var(--text-2xl);
    font-weight: var(--font-semibold);
  }

  .you__me img {
    inline-size: 100%;
    block-size: 100%;
    max-inline-size: none;
    object-fit: cover;
  }

  .you__who {
    min-inline-size: 0;
  }

  .you__name,
  .you__h {
    margin: 0;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-weight: var(--heading-weight, var(--font-semibold));
    overflow-wrap: anywhere;
  }

  .you__name {
    font-size: var(--text-2xl);
    line-height: var(--leading-tight);
    letter-spacing: var(--tracking-tight);
  }

  .you__h {
    font-size: var(--text-lg);
    line-height: var(--leading-snug);
  }

  .you__quiet {
    margin: 0;
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
    text-wrap: pretty;
  }

  .you__failed {
    margin: 0;
    color: var(--color-text-secondary);
  }

  .you__link {
    color: inherit;
    text-decoration: underline;
    text-decoration-thickness: var(--border-width);
    text-underline-offset: 0.2em;
    text-decoration-color: color-mix(in oklab, currentColor 40%, transparent);
  }

  .you__link:hover {
    color: var(--color-link);
  }

  .you__head {
    font-weight: var(--font-semibold);
    color: var(--color-text);
  }

  .you__words {
    display: grid;
    min-inline-size: 0;
  }

  /* H `ap-rungs`: each rung its own card, ticked or a dashed ring. */
  .you__rungs {
    display: grid;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .you__rung {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: var(--space-2) var(--space-3);
    align-items: center;
    padding: var(--space-3) var(--space-4);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
  }

  .you__rung .you__btn {
    grid-column: 2;
    justify-self: start;
  }

  @media (--breakpoint-md) {
    .you__rung {
      grid-template-columns: auto minmax(0, 1fr) auto;
    }

    .you__rung .you__btn {
      grid-column: auto;
    }
  }

  .you__mark {
    display: grid;
    place-items: center;
    inline-size: var(--space-8);
    block-size: var(--space-8);
    border: var(--border-width-thick) dashed var(--color-border-strong);
    border-radius: var(--radius-full);
    color: var(--color-on-interactive);
  }

  .you__rung[data-on] .you__mark {
    border-color: transparent;
    background: var(--color-interactive);
  }

  /* H `hp-btn` primary, small: the brand's button. */
  .you__btn {
    display: inline-flex;
    align-items: center;
    min-block-size: var(--space-9);
    padding: var(--space-1) var(--space-3);
    border-radius: var(--radius-button);
    background: var(--color-interactive);
    color: var(--color-on-interactive);
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    text-decoration: none;
    white-space: nowrap;
    transition: var(--transition-colors);
  }

  .you__btn:hover {
    background: var(--color-interactive-hover);
  }

  /* H `ap-rows`: one card, a row for each setting, behind hairlines. */
  .you__rows {
    display: grid;
    margin: 0;
    padding: 0;
    list-style: none;
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    overflow: clip;
  }

  .you__row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-3);
    align-items: center;
    min-block-size: var(--space-12);
    padding: var(--space-3) var(--space-4);
  }

  .you__row + .you__row {
    border-block-start: var(--border-width) var(--border-style) var(--color-border);
  }

  .you__row-words {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: var(--space-3);
    align-items: center;
    min-inline-size: 0;
  }

  /* The row's words are its switch's label (the whole row flips it), but
     not a form label: base.css's label face and margin are not theirs. */
  label.you__row-words {
    margin: 0;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .you__row-words :global(svg) {
    flex: none;
    inline-size: var(--space-5);
    block-size: var(--space-5);
    max-inline-size: none;
    color: var(--color-text-secondary);
  }

  /* H `ap-more`: a quiet link-like button. */
  .you__more {
    padding: var(--space-1) 0;
    border: 0;
    background: none;
    color: var(--color-link);
    font: inherit;
    font-size: var(--text-sm);
    white-space: nowrap;
    text-decoration: underline;
    text-decoration-thickness: var(--border-width);
    text-underline-offset: 0.2em;
    text-decoration-color: color-mix(in oklab, currentColor 40%, transparent);
    cursor: pointer;
  }

  .you__link:focus-visible,
  .you__btn:focus-visible,
  .you__more:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }
</style>
