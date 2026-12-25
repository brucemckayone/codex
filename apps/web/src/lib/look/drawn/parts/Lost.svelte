<!--
  @component A page that failed, in the drawn look: what happened in plain
  words, and the one or two things that help. It comes with the look itself
  (`../inside`, `../visit`) and fetches nothing: with the line down there
  would be nothing to fetch it with.

  The load's own message is not shown. It is written for whoever reads the
  logs; the words here go by the status alone.
-->
<script lang="ts">
  import { browser } from '$app/environment';
  import { page } from '$app/state';
  import * as m from '$paraglide/messages';
  import { type Fault, faultOf } from './fault';
  import OneWord from './OneWord.svelte';

  interface Props {
    /** The space's own name. */
    space: string;
    signedIn: boolean;
  }

  const { space, signedIn }: Props = $props();

  const connected = () => !browser || navigator.onLine;

  // Asked once for each failure: a line that comes back does not change what happened.
  const fault = $derived.by((): Fault => {
    void page.error;
    return faultOf({ status: page.status, signedIn, connected: connected() });
  });
  const here = $derived(`${page.url.pathname}${page.url.search}`);

  const WORDS: Record<Fault, { title: () => string; say: () => string }> = {
    gone: { title: m.drawn_lost_gone, say: m.drawn_lost_gone_say },
    signin: { title: m.drawn_lost_signin, say: m.drawn_lost_signin_say },
    shut: { title: m.drawn_lost_shut, say: m.drawn_lost_shut_say },
    line: { title: m.drawn_lost_line, say: m.drawn_lost_line_say },
    unread: { title: m.drawn_lost_unread, say: m.drawn_lost_unread_say },
    broke: { title: m.drawn_lost_broke, say: m.drawn_lost_broke_say },
  };
  const title = $derived(WORDS[fault].title());

  /** Pressed, and there was still no connection. */
  let still = $state(false);
  // Without a connection a reload would leave the browser's own page here
  // instead of this one, so it is not tried.
  function again() {
    if (connected()) location.reload();
    else still = true;
  }

  // Only where there is a page to go back to, which the server cannot know.
  let cameFrom = $state(false);
  $effect(() => {
    cameFrom = history.length > 1;
  });
</script>

<svelte:head>
  <title>{title} | {space}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

{#snippet home(first: boolean)}
  <a class={first ? 'dr-btn' : 'ow__q ink-under'} href="/">{m.drawn_lost_home({ space })}</a>
{/snippet}

<OneWord {title} lines={[still && fault === 'line' ? m.drawn_lost_line_still() : WORDS[fault].say()]}>
  {#if fault === 'line'}
    <button type="button" class="dr-btn" onclick={again}>{m.drawn_try_again()}</button>
  {:else if fault === 'unread' || fault === 'broke'}
    <!-- A plain link to this same page, so it works before any script has. -->
    <a class="dr-btn" href={here} data-sveltekit-reload>{m.drawn_try_again()}</a>
    {@render home(false)}
  {:else if fault === 'signin'}
    <a class="dr-btn" href={`/login?redirect=${encodeURIComponent(here)}`}>{m.drawn_lost_signin_do()}</a>
    {@render home(false)}
  {:else}
    {@render home(true)}
  {/if}
  {#if cameFrom && fault !== 'line'}
    <button type="button" class="ow__q ink-under" onclick={() => history.back()}>{m.drawn_lost_back()}</button>
  {/if}
</OneWord>
