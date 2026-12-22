<!--
  @component FrontFoot

  The Front's footer (H `footer`): the way around and who runs this. The
  org's mark, name and line; what it makes; the org's own pages; and the
  person's own two doors. Terms and privacy are the platform's, on its own
  address (a tenant host has no such pages, Codex-6wkr1).
-->
<script lang="ts">
  import { page } from '$app/state';
  import type { FrontImage } from '$lib/front/front-model';
  import { buildPlatformUrl } from '$lib/utils/subdomain';

  interface Props {
    name: string;
    line: string;
    logo: FrontImage | null;
    /** More than one person makes the work here. */
    many: boolean;
  }

  const { name, line, logo, many }: Props = $props();
  /** A logo is stored as uploaded: one file, no sizes to choose from. */
  const logoUrl = $derived(logo?.src ?? null);

  const login = `/login?redirect=${encodeURIComponent('/')}`;
  const join = `/register?redirect=${encodeURIComponent('/')}`;
  const cols = $derived([
    {
      title: 'Watch, listen, read',
      links: [
        ['Videos', '/explore?type=video'],
        ['Recordings', '/explore?type=audio'],
        ['Articles', '/explore?type=written'],
        ['Portals', '/portals'],
      ],
    },
    {
      title: name.length > 24 ? 'About us' : name,
      links: [
        [many ? 'The people' : 'Your guide', '/creators'],
        ['Membership', '/pricing'],
      ],
    },
    {
      title: 'You',
      links: [
        ['Sign in', login],
        ['Join free', join],
      ],
    },
  ]);
</script>

<footer class="fr-foot">
  <div class="fr-wrap">
    <div class="fr-foot__grid">
      <div class="fr-foot__brand">
        {#if logo}
          <img src={logoUrl} alt="" width={logo.w} height={logo.h} loading="lazy" decoding="async" />
        {/if}
        <p class="fr-foot__name">{name}</p>
        {#if line}<p>{line}</p>{/if}
      </div>
      {#each cols as col (col.title)}
        <div class="fr-foot__col">
          <p class="fr-foot__h">{col.title}</p>
          <ul>
            {#each col.links as [text, href] (href)}
              <li><a {href}>{text}</a></li>
            {/each}
          </ul>
        </div>
      {/each}
    </div>
    <p class="fr-foot__base">
      <span>Powered by Revelations</span>
      <a href={buildPlatformUrl(page.url, '/about')}>About</a>
      <a href={buildPlatformUrl(page.url, '/terms')}>Terms</a>
      <a href={buildPlatformUrl(page.url, '/privacy')}>Privacy</a>
    </p>
  </div>
</footer>
