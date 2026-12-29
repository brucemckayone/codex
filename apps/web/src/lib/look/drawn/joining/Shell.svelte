<!--
  @component Round signing in and joining: the visitors' bar, Menu and foot,
  and the lake before sunrise behind the words. The lake is a picture and no
  more: it is read once the page is painted, and every form works before it,
  without it, and with no script at all.

  It is told where the words are, how much of a form is filled and where the
  water was touched. Never what was typed.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import { navigating, page } from '$app/state';
  import { NavigationProgress } from '$lib/components/ui/Feedback/NavigationProgress';
  import type { OrganizationData } from '$lib/types';
  import * as m from '$paraglide/messages';
  import MARK from '../art/mark-288.webp?url';
  import { oncePainted } from '../land/after-paint';
  import End from '../visit/End.svelte';
  import Start from '../visit/Start.svelte';
  import Arrived from './Arrived.svelte';
  import { createGoingIn, shareJoining } from './going-in.svelte';
  import type { Lake } from './lake';
  import { lightOf } from './light';

  interface Props {
    org: OrganizationData;
    look: { fonts: string; sheets: readonly string[] };
    children: Snippet;
  }

  const { org, look, children }: Props = $props();
  const uid = $props.id();
  const going = createGoingIn();
  shareJoining(going);

  let root = $state<HTMLElement>();
  let menuOpen = $state(false);
  let lake = $state.raw<Lake | null>(null);
  const membership = $derived(org.enableSubscriptions ?? true);
  /** Signing in, "You are in" takes the place of the form. */
  const back = $derived(going.who === 'back' && going.light === 'day');
  /**
   * The way on: in the first HTML after the link in their email, and from the
   * press when they sign in. It stands through all of it, whatever fades.
   */
  const confirmed = $derived(page.data as { status?: string; signedIn?: boolean; next?: string });
  const on = $derived(
    going.to ?? (confirmed.status === 'success' && confirmed.signedIn ? (confirmed.next ?? null) : null)
  );
  /**
   * They are told that they are in, so nothing round it offers signing in or
   * joining. Signing in, that is as the bar and the foot come back by day: what
   * is left in them moves up while neither is to be seen.
   */
  const arrived = $derived(going.who === 'back' ? back : on !== null);
  let way = $state<HTMLAnchorElement>();
  $effect(() => {
    if (going.who && !going.through) way?.focus({ preventScroll: true });
  });
  function straight(event: MouseEvent) {
    if (!going.who || event.metaKey || event.ctrlKey || event.shiftKey) return;
    // The page is on its way already: it is only let through. With none on its
    // way (there was no line) the link goes again, as any link does.
    if (navigating.to) event.preventDefault();
    going.release();
  }

  onMount(() =>
    oncePainted(async (gone) => {
      const { startLake } = await import('./lake');
      if (gone.aborted || !root) return undefined;
      const started = startLake(root, () => {
        lake = started;
        going.watered(started);
        glow();
      }, () => {
        lake = null;
        going.watered(null);
      });
      return started;
    })
  );

  /** How far along they are: from how much is written, and never what. */
  function glow() {
    if (!root || going.who) return;
    const fields = [...root.querySelectorAll<HTMLInputElement>('.jn input:not([type=hidden])')];
    lake?.light(
      lightOf(
        page.route.id,
        fields.map((field) => field.value.length),
        fields.some((field) => field === document.activeElement)
      )
    );
  }
  const fieldOf = (event: Event) => (event.target instanceof HTMLInputElement ? event.target : null);
  function onfocusin(event: FocusEvent) {
    const field = fieldOf(event);
    if (!field) return;
    lake?.at(field);
    glow();
  }
  function oninput(event: Event) {
    const field = fieldOf(event);
    if (!field) return;
    lake?.typed(field);
    glow();
  }
  function onpointerdown(event: PointerEvent) {
    if (event.target instanceof Element && !event.target.closest('a, button, input, label')) {
      lake?.touched(event.clientX, event.clientY);
    }
  }

  // Another of these pages, or another answer: the words are elsewhere. While
  // the sun comes up there are none, and the lines are let go of everywhere:
  // told of the old ones, the lake kept a dark patch where each had been.
  $effect(() => {
    void page.route.id;
    void page.form;
    if (going.light === 'turning' || going.opens) return;
    lake?.words();
    glow();
  });
  $effect(() => lake?.cover(menuOpen));
</script>

<svelte:head>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
  <link rel="stylesheet" href={look.fonts} />
  {#each look.sheets as sheet (sheet)}
    <link rel="stylesheet" href={sheet} />
  {/each}
</svelte:head>

<div class="org-layout" data-look="drawn" data-frame="visit" data-ground={going.light === 'day' ? undefined : 'dark'} data-joining={going.light} data-opens={going.opens ? '' : undefined} data-lake={lake ? '' : undefined} bind:this={root}>
  <div class="jn-scene" aria-hidden="true">
    <div class="jn-sun"><i></i><img src={MARK} alt="" width="288" height="288" /></div>
    <canvas></canvas>
  </div>
  <!-- While the sun comes up the page is on its way, and the sun says so. Hidden and not taken away: with none here the app's own bar draws. -->
  <div hidden={!!going.who && !going.waits}><NavigationProgress placement="brand" /></div>
  <Start {org} user={null} {arrived} {membership} {menuOpen} onMenuChange={(open) => (menuOpen = open)} />
  <!-- The lake is touched where nothing else is: a picture, not a control. -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <main class="org-main" id="main-content" tabindex="-1" {onfocusin} onfocusout={glow} {oninput} onchange={glow} {onpointerdown}>
    <!-- Kept while they go in: the form is what is still sending them on. -->
    <div hidden={back}>{@render children()}</div>
    {#if back}<Arrived>{m.drawn_joining_arrived_back()}</Arrived>{/if}
    {#if on}
      <p class="jn-on">
        <a class="dr-btn" href={on} data-sveltekit-reload aria-describedby="{uid}-in" bind:this={way} onclick={straight}>{m.drawn_joining_straight()}</a>
        <span class="hid" id="{uid}-in">{m.drawn_joining_arrived_h()}</span>
      </p>
    {/if}
  </main>
  <End {membership} signedIn={arrived} />
</div>
