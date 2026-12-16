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
  - Settings: Dark theme (the whole row flips it, H round 9), Add <org> to
    your home screen (How), the Studio for the team (the phone's only way
    there), Sign out. H's "Email me when new work lands" is left out until
    the app sends that email (Codex-pgq9e): no switch that does nothing.

  Wide (from 1280) the place and the settings sit side by side (H fy.css).
  A failed read keeps its box and says so; it never shows a wrong rung.
-->
<script lang="ts">
  import { page } from '$app/state';
  import {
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
  import { submitFormPost } from '$lib/utils/navigation';
  import { useStudioAccess } from '$lib/utils/studio-access.svelte';
  import { installLine, rungsOf, type YouPageData } from '$lib/you/place';
  import * as m from '$paraglide/messages';
  import YouAccount from './YouAccount.svelte';
  import YouProfile from './YouProfile.svelte';

  interface Props {
    data: YouPageData;
    user: LayoutUser;
    orgName: string;
    /** The org's logo serves as its home-screen icon (else the platform's). */
    ownIcon: boolean;
  }

  const { data, user, orgName, ownIcon }: Props = $props();

  const uid = $props.id();
  const rungs = $derived(data.place.ok ? rungsOf(data.place.value, orgName) : []);

  const dark = $derived(themeState.theme === 'dark');
  function setDark(next: boolean) {
    if (next !== dark) toggleTheme();
  }

  const studio = useStudioAccess(() => ({ user, url: page.url }));
</script>

<div class="you-page">
  <div class="you">
    <YouProfile {user} {orgName} />

    <section class="you__part you__part--place" aria-labelledby="{uid}-place">
      <h2 class="you__h" id="{uid}-place">{m.you_place({ org: orgName })}</h2>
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
                <a class="you__btn" href="/membership">{m.you_see_membership()}</a>
              {:else if rung.manage}
                <a class="you__btn" data-v={rung.manage} href="/membership">{m.you_your_membership()}</a>
              {/if}
            </li>
          {/each}
        </ol>
      {:else}
        <p class="you__failed" role="status">{m.you_place_failed()}</p>
      {/if}
    </section>

    <section class="you__part you__part--acct" aria-labelledby="{uid}-acct">
      <h2 class="you__h" id="{uid}-acct">{m.you_account()}</h2>
      <YouAccount {user} labelledby="{uid}-acct" />
    </section>

    <section class="you__part you__part--set" aria-labelledby="{uid}-settings">
    <h2 class="you__h" id="{uid}-settings">{m.you_settings()}</h2>
    <ul class="you__rows" aria-labelledby="{uid}-settings">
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
    </section>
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

  /* H `ap-you` (home-you kit/you.css): one column a phone wide; from 1024
     the profile across the top, Your place on the left, Your account and
     Settings on the right. */
  .you {
    display: grid;
    gap: var(--space-6);
    max-inline-size: 40rem;
    min-inline-size: 0;
  }

  .you__part {
    display: grid;
    gap: var(--space-3);
    align-content: start;
    min-inline-size: 0;
  }

  @media (--breakpoint-lg) {
    .you {
      max-inline-size: 72rem;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: var(--space-10);
      align-items: start;
    }

    .you > :global(:is(.you-id, .mem-edit)) {
      grid-column: 1 / -1;
    }

    .you__part--place {
      grid-column: 1;
      grid-row: 2 / span 2;
    }

    .you__part--acct {
      grid-column: 2;
      grid-row: 2;
    }

    .you__part--set {
      grid-column: 2;
      grid-row: 3;
    }
  }

  .you__h {
    margin: 0;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-weight: var(--heading-weight, var(--font-semibold));
    overflow-wrap: anywhere;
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

  /* A member's Your membership: H's quiet button (the brand's while a
     payment is due). */
  .you__btn[data-v='quiet'] {
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    background: transparent;
    color: var(--color-text);
    font-weight: var(--font-medium);
  }

  .you__btn[data-v='quiet']:hover {
    background: var(--color-surface-secondary);
  }

  .you__btn:not([data-v='quiet']):hover {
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

  .you__btn:focus-visible,
  .you__more:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }
</style>
