<!--
  @component You, in the drawn look: the same person, facts, forms and
  settings as `$lib/components/you/YouPage.svelte`; only the drawing is its
  own.

  Their picture (or the mark, drawn as they arrive) and their name; what they
  have here, each with a tick or an open ring; their account; and the few
  settings, each a whole row to press. Where they stand could not be read: that
  part says so, and the rest of the page is as it was.
-->
<script module lang="ts">
  import sheet from '../styles/you.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { page } from '$app/state';
  import { SIGN_OUT_ACTION, signOut } from '$lib/auth/sign-out';
  import type { PlaceSets } from '$lib/org-copy/place-sets';
  import { lessMotion } from '$lib/motion/less-motion.svelte';
  import { themeState, toggleTheme } from '$lib/theme.svelte';
  import type { LayoutUser } from '$lib/types';
  import { useStudioAccess } from '$lib/utils/studio-access.svelte';
  import { installLine, type YouPageData } from '$lib/you/place';
  import * as m from '$paraglide/messages';
  import Failed from '../parts/Failed.svelte';
  import Icon from '../parts/Icon.svelte';
  import Account from '../you/Account.svelte';
  import { haveOf, moreOf } from '../you/have';
  import Who from '../you/Who.svelte';

  interface Props {
    data: YouPageData;
    /** The same sets `data` was worked out from: what is counted and named. */
    sets: PlaceSets;
    user: LayoutUser;
    orgName: string;
    /** The space's own logo serves as its icon on a phone. */
    ownIcon: boolean;
  }

  const { data, sets, user, orgName, ownIcon }: Props = $props();
  const uid = $props.id();

  const have = $derived(data.place.ok ? haveOf(data.place.value, moreOf(sets), orgName) : null);
  const studio = useStudioAccess(() => ({ user, url: page.url }));

  /** Awake, it goes by the one way there is: what is unsent first, then what this place holds of them. */
  function out(event: SubmitEvent) {
    event.preventDefault();
    signOut();
  }
</script>

<div class="dr-page dr-wrap yu">
  <Who {user} {orgName} />

  <div class="yu__two">
    <div>
      <section aria-labelledby="{uid}-have">
        <h2 id="{uid}-have">{m.drawn_you_have()}</h2>
        {#if have}
          <ul class="yu__have" aria-labelledby="{uid}-have">
            {#each have as one (one.id)}
              <li>
                {#if one.on}<Icon name="check" />{:else}<i class="yu__o" aria-hidden="true"></i>{/if}
                <div>
                  <b>{one.head}</b>
                  {#if one.text}<p>{one.text}</p>{/if}
                  {#if one.go}<a class="ink-under" href={one.go.href}>{one.go.label}</a>{/if}
                </div>
              </li>
            {/each}
          </ul>
        {:else}
          <Failed say={m.drawn_you_have_failed()} />
        {/if}
      </section>

      <section class="yu__acc" aria-labelledby="{uid}-acc">
        <h2 id="{uid}-acc">{m.you_account()}</h2>
        <Account {user} labelledby="{uid}-acc" />
      </section>
    </div>

    <section aria-labelledby="{uid}-set">
      <h2 id="{uid}-set">{m.you_settings()}</h2>
      <ul class="yu__set" aria-labelledby="{uid}-set">
        <li>
          <button
            type="button"
            class="yu__s"
            role="switch"
            aria-checked={themeState.theme === 'dark'}
            aria-labelledby="{uid}-dark"
            aria-describedby="{uid}-dark-say"
            onclick={() => toggleTheme()}
          >
            <span><b id="{uid}-dark">{m.drawn_dark()}</b><span class="yu__p" id="{uid}-dark-say">{m.drawn_you_dark_line()}</span></span>
            <!-- Drawn by the page's own theme, so it is right before anything runs. -->
            <span class="yu__w" aria-hidden="true">
              <i class="ink-line"></i>
              <small><span class="dr-when-light">{m.drawn_you_off()}</span><span class="dr-when-dark">{m.drawn_you_on()}</span></small>
            </span>
          </button>
        </li>
        <li>
          <button
            type="button"
            class="yu__s"
            role="switch"
            aria-checked={lessMotion.on}
            aria-labelledby="{uid}-less"
            aria-describedby="{uid}-less-say"
            onclick={() => lessMotion.toggle()}
          >
            <span><b id="{uid}-less">{m.drawn_you_less()}</b><span class="yu__p" id="{uid}-less-say">{m.drawn_you_less_line()}</span></span>
            <!-- By the page's own mark, as the one above. -->
            <span class="yu__w yu__w--less" aria-hidden="true">
              <i class="ink-line"></i>
              <small><span>{m.drawn_you_off()}</span><span>{m.drawn_you_on()}</span></small>
            </span>
          </button>
        </li>
        <!-- Not where it already runs as an app (you.css). -->
        <li class="yu__phone">
          <details>
            <summary class="yu__s">
              <span><b>{m.drawn_you_phone({ org: orgName })}</b><span class="yu__p">{installLine(orgName, ownIcon)}</span></span>
              <span class="yu__go">{m.you_install_how()}<Icon name="down" /></span>
            </summary>
            <dl>
              <div><dt>{m.drawn_you_phone_iphone()}</dt><dd>{m.drawn_you_phone_iphone_how()}</dd></div>
              <div><dt>{m.drawn_you_phone_android()}</dt><dd>{m.drawn_you_phone_android_how()}</dd></div>
            </dl>
          </details>
        </li>
        {#if studio.canAccessStudio}
          <li>
            <a class="yu__s" href={studio.studioHref}>
              <span><b>{m.nav_studio()}</b><span class="yu__p">{m.drawn_you_studio_line()}</span></span>
              <span class="yu__go">{m.you_studio_open()}<Icon name="right" /></span>
            </a>
          </li>
        {/if}
        <li>
          <!-- A form, so that it signs them out before a line of ours has run as well:
               on somebody else's computer they believe they are out, and walk away. -->
          <form method="POST" action={SIGN_OUT_ACTION} onsubmit={out}>
            <button class="yu__s">
              <span><b>{m.you_sign_out()}</b><span class="yu__p">{m.drawn_you_out_line()}</span></span>
              <span class="yu__go"><Icon name="out" /></span>
            </button>
          </form>
        </li>
      </ul>
    </section>
  </div>
</div>
