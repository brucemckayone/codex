<!--
  @component What stands before a public page, for somebody who has not
  joined: the space's name, the few ways there are, signing in and joining. On
  a phone, the name and the Menu, which is a whole screen of the same.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { page } from '$app/state';
  import * as Dialog from '$lib/components/ui/Dialog';
  import type { LayoutUser } from '$lib/types';
  import * as m from '$paraglide/messages';
  import Mark from '../frame/Mark.svelte';
  import { drawMoves } from '../move/while-it-stands';
  import Join from './Join.svelte';
  import { doors, isAt, publicPlaces } from './places';

  interface Props {
    org: { id: string; name: string };
    user: LayoutUser | null;
    /** The space sells a membership. */
    membership?: boolean;
    menuOpen: boolean;
    onMenuChange: (open: boolean) => void;
  }

  const { org, user, membership = true, menuOpen, onMenuChange }: Props = $props();
  const menuId = $props.id();

  const places = $derived(publicPlaces(membership));
  const to = $derived(doors(page.url));
  const current = (at: boolean): 'page' | undefined => (at ? 'page' : undefined);

  // The bar says all of it from here up, and an open Menu closes.
  const wide = new MediaQuery('(min-width: 53.76rem)', false);
  $effect(() => {
    if (menuOpen && wide.current) onMenuChange(false);
  });
  const shut = () => onMenuChange(false);

  // While this stands, the look draws the moves between the pages.
  onMount(drawMoves);
</script>

<header class="vb">
  <a class="dr-me" href="/"><Mark /><span>{org.name}</span></a>
  <nav aria-label={m.drawn_places()}>
    {#each places as place (place.href)}
      <a href={place.href} aria-current={current(isAt(place, page.url.pathname))}><span class="ink-under">{place.label}</span></a>
    {/each}
    {#if !user}<a href={to.signIn} aria-current={current(page.url.pathname === '/login')}><span class="ink-under">{m.drawn_visit_sign_in()}</span></a>{/if}
    <Join orgId={org.id} signedIn={!!user} href={to.join} />
  </nav>
  <button type="button" class="dr-burger" aria-haspopup="dialog" aria-expanded={menuOpen} aria-controls={menuId} onclick={() => onMenuChange(true)}>
    <i aria-hidden="true"></i><span>{m.drawn_menu()}</span>
  </button>
</header>

{#snippet way(href: string, label: string, line: string, at: boolean)}
  <li>
    <a {href} aria-current={current(at)} onclick={shut}><b><span class="ink-under">{label}</span></b><span>{line}</span></a>
  </li>
{/snippet}

<Dialog.Root bind:open={() => menuOpen, (next) => next !== menuOpen && onMenuChange(next)}>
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
            {#each places as place (place.href)}{@render way(place.href, place.label, place.line, isAt(place, page.url.pathname))}{/each}
            {#if !user}{@render way(to.signIn, m.drawn_visit_sign_in(), m.drawn_visit_sign_in_line(), page.url.pathname === '/login')}{/if}
          </ul>
        </nav>
        <div class="dr-menu__end">
          <div class="dr-menu__join">
            <Join orgId={org.id} signedIn={!!user} href={to.join} onpress={shut} />
            <p>{m.drawn_visit_free()}</p>
          </div>
        </div>
      </div>
    </Dialog.Body>
  </Dialog.Content>
</Dialog.Root>
