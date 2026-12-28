<!--
  @component What stands before a public page, for somebody who has not
  joined: the space's name, the few ways there are, the light, signing in and
  joining. On a phone, the name and the Menu, which is a whole screen of the
  same. Signed in and not joined, their own name stands where signing in was,
  with their account and the way out.
-->
<script lang="ts">
  import { type Component, onMount } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { signOut } from '$lib/auth/sign-out';
  import * as Dialog from '$lib/components/ui/Dialog';
  import type { LayoutUser } from '$lib/types';
  import * as m from '$paraglide/messages';
  import { drawIn } from '../frame/draw-in.svelte';
  import Mark from '../frame/Mark.svelte';
  import { nowhere, outOfMenu } from '../frame/out-of-menu';
  import ThemeButton from '../frame/ThemeButton.svelte';
  import { drawMoves } from '../move/while-it-stands';
  import Icon from '../parts/Icon.svelte';
  import { watchSteps } from '../parts/step.svelte';
  import { type AccountWay, accountWays } from './account';
  import Join from './Join.svelte';
  import { doors, isAt, isSigningIn, publicPlaces, quietPlaces } from './places';

  interface Props {
    org: { id: string; name: string };
    user: LayoutUser | null;
    /** In a moment ago, and on their way on: nobody's name is known yet, and there is no signing in or joining to offer. */
    arrived?: boolean;
    /** The space sells a membership. */
    membership?: boolean;
    menuOpen: boolean;
    onMenuChange: (open: boolean) => void;
    /** The Menu is left for another site: its step is not one to come back to, and closing it must not go Back. */
    onleave?: () => void;
    onSearch?: () => void;
  }

  const { org, user, arrived = false, membership = true, menuOpen, onMenuChange, onleave, onSearch }: Props = $props();
  const menuId = $props.id();

  const places = $derived(publicPlaces(membership));
  const inTheMenu = $derived([...places, ...quietPlaces()]);
  const to = $derived(doors(page.url));
  const current = (at: boolean): 'page' | undefined => (at ? 'page' : undefined);

  // The bar says all of it from here up, and an open Menu closes.
  const wide = new MediaQuery('(min-width: 53.76rem)', false);
  $effect(() => {
    if (menuOpen && wide.current) onMenuChange(false);
  });
  const shut = () => onMenuChange(false);
  /** What the Menu was shut by: where the focus goes then. Its own Close, or Back, gives it to the button that opened it. */
  let by = $state<'a link' | 'Search' | null>(null);
  $effect(() => {
    if (menuOpen) by = null;
  });
  function leave(event: MouseEvent) {
    if (outOfMenu(event, { shut, onleave })) by = 'a link';
  }

  // Search takes the Menu's place, and its step: one Back from it is the page.
  // It has its field ready, so that is where the closing Menu leaves the focus.
  function seek() {
    by = 'Search';
    onSearch?.();
    shut();
  }
  const itsField = () => document.querySelector<HTMLElement>('[data-search-screen] input');

  // Their name opens their account once its menu is here; until then it leads there.
  let Account = $state.raw<Component<{ name: string; email: string; ways: readonly AccountWay[] }> | null>(null);
  $effect(() => {
    if (!user || !wide.current || Account) return;
    void import('./Account.svelte').then((read) => (Account = read.default), () => {});
  });

  // While this stands, the look draws the moves between the pages.
  onMount(drawMoves);
  // And whatever is raised over a page takes its step back before they go on.
  watchSteps();

  // The bar goes with the page, and comes back over it as they scroll up: as the
  // member's on a phone, by the same rule. Not on the lake, which is one screen.
  onMount(() => (isSigningIn(page.url.pathname) ? undefined : drawIn.listen(() => true, { inPage: true })));
  // Another page begins with it there. A choice made on this one leaves it as it
  // is, or what they pressed would move from under them.
  afterNavigate(({ from, to, type }) => {
    if (type !== 'enter' && from?.url.pathname !== to?.url.pathname) drawIn.open();
  });
</script>

<header class="vb dr-lift" data-lifted={drawIn.back ? '' : undefined} onfocusin={drawIn.onfocusin} {@attach drawIn.follow}>
  <a class="dr-me" href="/"><Mark /><span>{org.name}</span></a>
  {#if onSearch}<button type="button" class="vb-t vb-s" data-seek="bar" aria-label={m.search_screen()} aria-haspopup="dialog" onclick={onSearch}><Icon name="search" /></button>{/if}
  <nav aria-label={m.drawn_places()}>
    {#each places as place (place.href)}
      <a href={place.href} aria-current={current(isAt(place, page.url.pathname))}><span class="ink-under">{place.label}</span></a>
    {/each}
    <ThemeButton quiet class="vb-t" />
    {#each user ? [user] : [] as me (me.email)}
      {@const ways = accountWays(me, page.url)}
      {#if Account}<Account name={me.name} email={me.email} {ways} />{:else}<a class="vb-me" href={ways[0].href}><span class="ink-under"><span>{me.name}</span></span></a>{/if}
    {:else}
      {#if !arrived}<a href={to.signIn} aria-current={current(page.url.pathname === '/login')}><span class="ink-under">{m.drawn_visit_sign_in()}</span></a>{/if}
    {/each}
    <Join orgId={org.id} signedIn={!!user} href={to.join} />
  </nav>
  <button type="button" class="dr-burger" aria-haspopup="dialog" aria-expanded={menuOpen} aria-controls={menuId} onclick={() => onMenuChange(true)}>
    <i aria-hidden="true"></i><span>{m.drawn_menu()}</span>
  </button>
</header>

{#snippet way(href: string, label: string, line: string, at: boolean)}
  <li>
    <a {href} aria-current={current(at)} onclickcapture={leave}><b><span class="ink-under">{label}</span></b><span>{line}</span></a>
  </li>
{/snippet}

<Dialog.Root bind:open={() => menuOpen, (next) => next !== menuOpen && onMenuChange(next)} closeFocus={by === 'Search' ? itsField : by ? nowhere : undefined}>
  <Dialog.Content id={menuId} variant="drawer" maxWidth="100vw" flush edge={false} closeButton={false} surface="base" overlay="dim">
    <Dialog.Header><Dialog.Title class="sr-only">{m.drawn_menu()}</Dialog.Title></Dialog.Header>
    <Dialog.Body>
      <div class="dr-menu">
        <div class="dr-menu__top">
          <span class="dr-me"><Mark /><span>{org.name}</span></span>
          <button type="button" class="dr-burger" data-shut onclick={shut}><i aria-hidden="true"></i><span>{m.common_close()}</span></button>
        </div>
        <nav aria-label={m.drawn_places()}>
          <ul>
            {#if onSearch}
              <li>
                <button type="button" data-seek="menu" onclick={seek}><b><span class="ink-under">{m.search_screen()}</span></b><span>{m.drawn_search_ask_word()}</span></button>
              </li>
            {/if}
            {#each inTheMenu as place (place.href)}{@render way(place.href, place.label, place.line, isAt(place, page.url.pathname))}{/each}
            {#if !user && !arrived}{@render way(to.signIn, m.drawn_visit_sign_in(), m.drawn_visit_sign_in_line(), page.url.pathname === '/login')}{/if}
          </ul>
        </nav>
        <div class="dr-menu__end">
          {#if !arrived}
            <div class="dr-menu__join">
              <Join orgId={org.id} signedIn={!!user} href={to.join} onpress={shut} onfollow={leave} />
              <p>{m.drawn_visit_free()}</p>
            </div>
          {/if}
          <div class="dr-menu__own">
            {#each user ? [user] : [] as me (me.email)}
              <p class="vb-who"><b>{me.name}</b><br />{me.email}</p>
              {#each accountWays(me, page.url) as { href, label, icon } (href)}
                <a class="dr-menu__out" {href} onclickcapture={leave}><Icon name={icon} />{label}</a>
              {/each}
            {/each}
            <ThemeButton class="dr-menu__out" />
            {#if user}<button type="button" class="dr-menu__out" onclick={() => void signOut()}><Icon name="out" />{m.you_sign_out()}</button>{/if}
          </div>
        </div>
      </div>
    </Dialog.Body>
  </Dialog.Content>
</Dialog.Root>
