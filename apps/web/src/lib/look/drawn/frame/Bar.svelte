<!--
  @component The parts of the page they are on, in a row on glass: the bar at
  the foot on a computer, and on a phone Explore's kinds standing on the dock.
  Both are this one row; `dock.css` says where it stands.

  As the frame draws in, the bar on a computer closes round the part they are
  at, or round what is playing; on a phone the kinds come down between the two
  round ends and each word becomes its sign. How far each thing has to go is
  measured here, once it is drawn and again when a size changes; before that
  nothing has moved, so the server's paint is right without it.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { jumpTo } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import { reducedMotion } from '$lib/motion/view-transition';
  import Icon from '../parts/Icon.svelte';
  import { drawIn } from './draw-in.svelte';
  import { glide } from './glide';
  import type { Part } from './parts';

  interface Props {
    /** The foot of the frame, whose styles follow what is measured. */
    foot: HTMLElement | null;
    parts: readonly Part[];
    label: string;
    /** The kinds stand on the phone's dock. */
    row: boolean;
    /** Something is in the slot: what plays, or a page's banner. */
    song: boolean;
    /** What the slot holds. */
    slot: Snippet;
  }

  const { foot, parts, label, row, song, slot }: Props = $props();

  const wide = new MediaQuery('(min-width: 64rem)', false);
  let glass = $state<HTMLElement | null>(null);
  let nav = $state<HTMLElement | null>(null);
  let slotEl = $state<HTMLElement | null>(null);

  const current = $derived(parts.findIndex((part) => part.current));
  /** What is left when the bar has drawn in. */
  const kept = $derived(song ? -1 : Math.max(current, 0));

  const drawn = () => [...(nav?.querySelectorAll<HTMLElement>('.dr-act__a') ?? [])];
  const PAD = 4.5;

  /** On a computer: how much of the glass goes at each side, and how far what is left has to come. */
  function closeRound() {
    if (!foot || !glass || !nav) return;
    const el = song ? slotEl : drawn()[kept];
    if (!el) return;
    const left = song
      ? el.offsetLeft - glass.offsetLeft
      : nav.offsetLeft - glass.offsetLeft + el.offsetLeft - nav.scrollLeft;
    const l = Math.max(0, left - PAD);
    const r = Math.max(0, glass.offsetWidth - left - el.offsetWidth - PAD);
    const set = (name: string, value: number) => foot.style.setProperty(name, `${value.toFixed(1)}px`);
    set('--l', l);
    set('--r', r);
    set('--tx', (r - l) / 2);
    set('--fx', -(l + r) / 2);
  }

  /** On a phone: how far each kind has to go to stand between the two round ends, as its sign. */
  function comeBetween() {
    if (!foot || !nav || !row) return;
    const items = drawn().filter((el) => el.offsetWidth > 0);
    const end = foot.querySelector<HTMLElement>('.dr-dock__open')?.offsetWidth ?? 0;
    if (!items.length || !end) return;
    const gap = 8;
    const cell = (foot.offsetWidth - 2 * (end + gap)) / items.length;
    items.forEach((el, i) => {
      const x = end + gap - nav!.offsetLeft + cell * (i + 0.5) - el.offsetLeft - el.offsetWidth / 2;
      el.style.setProperty('--x', `${x.toFixed(1)}px`);
      el.style.setProperty('--cell', `${Math.min(cell, 50).toFixed(1)}px`);
    });
  }

  /** More parts than there is room for: the row fades where it goes on. */
  let more = $state({ before: false, after: false });
  function edges() {
    if (!nav) return;
    const after = nav.scrollWidth - nav.clientWidth - nav.scrollLeft > 4;
    const before = nav.scrollLeft > 4;
    if (after !== more.after || before !== more.before) more = { before, after };
  }

  function measure() {
    edges();
    if (wide.current) closeRound();
    else comeBetween();
  }

  // Measured in the observer's turn, which comes once as it begins: the page
  // has been laid out by then and is not painted yet. Asked for here, in the
  // middle of a new page, the browser had to style all of it once more.
  $effect(() => {
    void parts;
    void kept;
    void current;
    void wide.current;
    const boxes = [glass, nav, slotEl, foot].filter((el) => el !== null);
    if (!boxes.length) return;
    let fresh = true;
    const watch = new ResizeObserver(() => {
      measure();
      if (fresh) slide();
      fresh = false;
    });
    for (const box of boxes) watch.observe(box);
    return () => watch.disconnect();
  });

  // The patch slides to the part they are at, and that part is always in view.
  let was: { key: string; x: number } | null = null;
  function slide() {
    const part = parts[current];
    const el = drawn()[current];
    if (!part || !el || !nav) {
      was = null;
      return;
    }
    const x = el.offsetLeft;
    if (was && was.key !== part.key && was.x !== x && !reducedMotion()) glide(el, was.x - x);
    was = { key: part.key, x };
    if (x < nav.scrollLeft || x + el.offsetWidth > nav.scrollLeft + nav.clientWidth) {
      nav.scrollLeft = x - (nav.clientWidth - el.offsetWidth) / 2;
    }
  }

  /** Drawn in to one part on a computer, a press on that part opens the bar again. */
  function onclickcapture(event: MouseEvent) {
    if (!drawIn.small || !wide.current) return;
    event.preventDefault();
    event.stopPropagation();
    drawIn.unfold();
  }

  function jump(target: string, first: boolean) {
    const still = reducedMotion();
    drawIn.hold(still ? 60 : 1100);
    if (!first) return jumpTo(target, still);
    // The page's first part begins at its very top.
    window.scrollTo({ top: 0, behavior: still ? 'instant' : 'smooth' });
    const title = document.querySelector<HTMLElement>('#main-content h1');
    if (!title) return;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }
  const firstJump = $derived(parts.find((part) => part.does === 'jump')?.key);
</script>

{#snippet words(part: Part)}{part.label}{#if part.count !== undefined}&nbsp;<small>{part.count}</small>{/if}{/snippet}

<div class="dr-act__bar">
  <i class="dr-act__glass" aria-hidden="true" bind:this={glass}></i>
  <i class="dr-act__ink" aria-hidden="true"></i>
  <div class="dr-act__in">
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
    <nav
      class="dr-act__parts"
      aria-label={label}
      hidden={parts.length === 0}
      data-on={more.after ? '' : undefined}
      data-back={more.before ? '' : undefined}
      bind:this={nav}
      onscroll={() => (edges(), wide.current && closeRound())}
      {onclickcapture}
    >
      {#each parts as part, i (part.key)}
        {@const own = part.does !== 'go' || !part.sign ? '' : undefined}
        {#if part.apart}<i class="dr-act__sep" aria-hidden="true" data-own={own}></i>{/if}
        {#if part.does === 'go' && part.off}
          <span class="dr-act__a" data-off data-own={own}>{@render words(part)}</span>
        {:else if part.does === 'go'}
          <a
            class="dr-act__a"
            href={part.href}
            aria-current={part.current ? 'page' : undefined}
            data-own={own}
            data-kept={i === kept ? '' : undefined}
            data-play={part.play ? '' : undefined}
            data-sveltekit-replacestate={part.replace ? '' : undefined}
            onclick={() => drawIn.hold(900)}
          >
            {#if part.play}<Icon name="play" /><span>{part.label}</span>
            {:else}<span class="dr-act__w">{@render words(part)}</span>{/if}
            {#if part.sign}<span class="dr-act__s" aria-hidden="true"><Icon name={part.sign} /></span>{/if}
          </a>
        {:else if part.does === 'jump'}
          <button
            type="button"
            class="dr-act__a"
            aria-current={part.current ? 'location' : undefined}
            data-own={own}
            data-kept={i === kept ? '' : undefined}
            onclick={() => jump(part.target, part.key === firstJump)}
          >{@render words(part)}</button>
        {:else}
          <button
            type="button"
            class="dr-act__a"
            aria-haspopup="dialog"
            aria-expanded={part.action.open}
            aria-label={part.action.ariaLabel}
            data-act
            data-own={own}
            data-kept={i === kept ? '' : undefined}
            onclick={part.action.onclick}
          >{@render words(part)}</button>
        {/if}
      {/each}
    </nav>
    <!-- WHAT PLAYS. `play`: the small player's place in the frame. On a phone it
         stands on the dock and comes down between its round ends (`--p`); on a
         computer it is in the bar, after the page's parts. -->
    <div class="dr-slot" bind:this={slotEl} hidden={!song}>{@render slot()}</div>
  </div>
</div>
