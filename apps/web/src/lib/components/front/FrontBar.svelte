<!--
  @component FrontBar

  The Front's bar (H `bar`): the org's mark and name, Explore and
  Membership, the account corner and the ask. In World and Stage it sits on
  the first screen's ground; in Letter, and over nothing, on the page's.

  The account corner is one box whatever it holds: "Sign in" in the first
  HTML, the person's initial filled in after load (`initial`).
-->
<script lang="ts">
  import { page } from '$app/state';
  import { buildPlatformUrl } from '$lib/utils/subdomain';
  import type { FrontImage } from '$lib/front/front-model';
  import FrontAsk from './FrontAsk.svelte';

  interface Props {
    name: string;
    /** The org's mark, with its own size. */
    logo: FrontImage | null;
    dark: boolean;
    ask: string;
    me: 'new' | 'signed';
    /** The signed-in person's initial, filled in after load. */
    initial: string | null;
    busy: boolean;
    onfollow: () => void;
  }

  const { name, logo, dark, ask, me, initial, busy, onfollow }: Props = $props();
  /** A logo is stored as uploaded: one file, no sizes to choose from. */
  const logoUrl = $derived(logo?.src ?? null);
  const login = `/login?redirect=${encodeURIComponent('/')}`;
</script>

<header class="fr-bar" data-dark={String(dark)}>
  <div class="fr-bar__in fr-wrap">
    <a class="fr-brand" href="/">
      {#if logo}
        <img class="fr-brand__logo" src={logoUrl} alt="" width={logo.w} height={logo.h} fetchpriority="high" decoding="async" />
      {/if}
      <span class="fr-brand__name" data-long={name.length > 18 ? '' : undefined}>{name}</span>
    </a>
    <nav class="fr-bar__nav" aria-label="Site">
      <a href="/explore">Explore</a>
      <a href="/pricing">Membership</a>
    </nav>
    <span class="fr-acct" data-fr-acct>
      {#if me === 'signed' && initial}
        <a class="fr-acct__me" href={buildPlatformUrl(page.url, '/account')} aria-label="Your account">{initial}</a>
      {:else}
        <a class="fr-acct__in" href={login}>Sign in</a>
      {/if}
    </span>
    <FrontAsk words={ask} signed="Follow" v={dark ? 'on-media' : 'primary'} size="sm" {me} {busy} {onfollow} />
  </div>
</header>
