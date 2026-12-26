<!--
  @component What stands after a public page: the same ways once more, those
  the bar has no room for, and the platform's own pages.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { buildPlatformUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import BrowserBar from '../frame/BrowserBar.svelte';
  import { doors, publicPlaces, quietPlaces } from './places';

  interface Props {
    /** The space sells a membership. */
    membership?: boolean;
    signedIn?: boolean;
  }

  const { membership = true, signedIn = false }: Props = $props();
  const ways = $derived([
    ...publicPlaces(membership),
    ...quietPlaces(),
    ...(signedIn ? [] : [{ href: doors(page.url).signIn, label: m.drawn_visit_sign_in() }]),
    { href: buildPlatformUrl(page.url, '/about'), label: m.footer_about() },
    { href: buildPlatformUrl(page.url, '/terms'), label: m.footer_terms() },
    { href: buildPlatformUrl(page.url, '/privacy'), label: m.footer_privacy() },
  ]);
  const platform = m.footer_powered_by_platform();
</script>

<BrowserBar />

<footer class="vf">
  <nav aria-label={m.drawn_visit_more()}>
    {#each ways as way (way.href)}<a href={way.href}>{way.label}</a>{/each}
  </nav>
  <p>{m.footer_powered_by({ platform })}<br />{m.drawn_visit_rights({ year: String(new Date().getFullYear()), platform })}</p>
</footer>
