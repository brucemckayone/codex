<!--
  @component PageBeside

  The page visitors see, beside the work, at a phone's or a desktop's true
  width and made small enough to fit. It is the real page in a frame
  (`page-talk.ts`), so a change shows here as it will show to them.

  IT IS NEVER THE ONLY COPY. When the page doesn't open, this says so and
  offers to try again, and everything beside it goes on working. A screen that
  needs the page gives something else to do meanwhile (`instead`).

  A frame that is not on screen loads nothing: a phone only shows it on the
  page's own step.

  @prop portal     What to draw: the draft as it is now
  @prop start      The size it opens at
  @prop whole      It fills the screen it is on, and says no sizes
  @prop place      What the part in view is called, said above the page
  @prop kept       What is written here is saved, so that may be said
  @prop onat       Another part came into view
  @prop onpressed  A part of the page was pressed
  @prop onwriting  The cursor is in one of its texts, or in none
  @prop onwrote    One of its texts, after a letter written on the page
  @prop ontyped    The name, after a letter written on the page
  @prop ondone     Enter, in the name
-->
<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { DesktopIcon, SmartphoneIcon } from '$lib/components/ui/Icon';
  import {
    type PageLine,
    type PagePart,
    PORTAL_PREVIEW,
    type ShownPortal,
    talkToPage,
  } from '$lib/portal-maker/page-talk';
  import * as m from '$paraglide/messages';

  type Size = 'phone' | 'desktop';
  interface Props {
    portal: ShownPortal;
    start?: Size;
    whole?: boolean;
    place?: string;
    kept?: boolean;
    onat?: (part: PagePart) => void;
    onpressed?: (part: PagePart) => void;
    onwriting?: (key: string | null, part: PagePart | null) => void;
    onwrote?: (key: string, text: string) => void;
    ontyped?: (title: string) => void;
    ondone?: () => void;
    /** To do meanwhile, when the page doesn't open. */
    instead?: Snippet;
  }

  const {
    portal,
    start = 'phone',
    whole = false,
    place = '',
    kept = true,
    onat,
    onpressed,
    onwriting,
    onwrote,
    ontyped,
    ondone,
    instead,
  }: Props = $props();

  const PHONE = 390;
  const DESKTOP = { least: 1200, most: 1440 };
  const TALLEST_PHONE = 844;
  /** As long as a slow line may take. Then it is said, and can be tried again. */
  const PATIENCE_MS = 12_000;

  /** On a phone it is the page at that phone's own width: no other to choose. */
  const phone = new MediaQuery('(max-width: 47.9375rem)');
  const own = $derived(whole || phone.current);

  // svelte-ignore state_referenced_locally
  let size = $state<Size>(start);
  let root: HTMLElement | undefined = $state();
  let frame: HTMLIFrameElement | undefined = $state();
  let room = $state({ w: 0, h: 0 });
  let there = $state(false);
  let lost = $state(false);
  let tries = $state(0);
  let line: PageLine | null = null;

  // The address the frame opens at. Another page is asked for in a message.
  // svelte-ignore state_referenced_locally
  const src = `${PORTAL_PREVIEW}?page=${encodeURIComponent(portal.page)}`;
  /** Once it has been on screen it stays: going away must not lose the place in it. */
  let wanted = $state(false);
  function measured(next: Partial<typeof room>): void {
    Object.assign(room, next);
    if (room.w && room.h) wanted = true;
  }

  const fit = $derived.by(() => {
    if (own && room.w < 700) return { w: room.w, h: room.h, k: 1 };
    const w =
      size === 'phone' ? PHONE : Math.max(DESKTOP.least, Math.min(DESKTOP.most, room.w));
    const k = Math.min(1, room.w / w || 1);
    const h = room.h / k;
    return { w, h: size === 'phone' ? Math.min(h, TALLEST_PHONE) : h, k };
  });

  let slow: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    void tries;
    if (!wanted) return;
    slow = setTimeout(() => (lost = true), PATIENCE_MS);
    return () => clearTimeout(slow);
  });

  onMount(() => {
    line = talkToPage(
      () => frame,
      (message) => {
        if (message.say === 'ready') {
          clearTimeout(slow);
          there = true;
          lost = false;
        }
        if (message.say === 'at') onat?.(message.part);
        if (message.say === 'pressed') onpressed?.(message.part);
        if (message.say === 'writing') onwriting?.(message.key, message.part);
        if (message.say === 'wrote') onwrote?.(message.key, message.text);
        if (message.say === 'typed') ontyped?.(message.title);
        if (message.say === 'done') ondone?.();
      }
    );
    line.show(portal);
    return () => line?.stop();
  });
  $effect(() => line?.show(portal));

  function again(): void {
    lost = false;
    there = false;
    line?.lost();
    tries += 1;
  }

  /** As this step wants it. A press on the other size holds until the next step. */
  export function sized(next: Size): void {
    size = next;
  }
  export function go(part: PagePart): void {
    line?.go(part);
  }
  /** Bring the page itself into view, where it stands under what is written. */
  export function show(): void {
    root?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  export function write(): void {
    line?.write();
  }
</script>

<section class="beside" class:whole bind:this={root} aria-label={m.portal_maker_beside()}>
  {#if !whole}
    <div class="beside__top">
      <p>{place}</p>
      {#if !own}
    <div class="beside__sizes" role="group" aria-label={m.portal_maker_beside_as()}>
      <button type="button" aria-pressed={size === 'phone'} onclick={() => (size = 'phone')}>
        <SmartphoneIcon size={16} />{m.portal_maker_beside_phone()}
      </button>
      <button type="button" aria-pressed={size === 'desktop'} onclick={() => (size = 'desktop')}>
        <DesktopIcon size={16} />{m.portal_maker_beside_desktop()}
      </button>
    </div>
      {/if}
    </div>
  {/if}
  <div
    class="beside__room"
    bind:clientWidth={null, (w) => measured({ w: w ?? 0 })}
    bind:clientHeight={null, (h) => measured({ h: h ?? 0 })}
  >
    {#if wanted}
      {#key tries}
        <iframe
          bind:this={frame}
          {src}
          title={m.portal_maker_beside_frame()}
          data-wait={there ? undefined : ''}
          inert={lost}
          style:width="{fit.w}px"
          style:height="{fit.h}px"
          style:transform={fit.k < 1 ? `scale(${fit.k})` : undefined}
          style:margin-inline="{(fit.w * fit.k - fit.w) / 2}px"
        ></iframe>
      {/key}
    {/if}
    {#if lost}
      <div class="beside__lost" role="alert">
        <p>{kept ? m.portal_maker_beside_lost_kept() : m.portal_maker_beside_lost()}</p>
        {@render instead?.()}
        <button type="button" onclick={again}>{m.portal_maker_beside_again()}</button>
      </div>
    {/if}
  </div>
</section>

<style>
  .beside {
    position: sticky;
    top: calc(var(--maker-top, 0px) + var(--space-4));
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: var(--space-2);
    height: calc(100dvh - var(--maker-top, 0px) - var(--space-10));
    min-width: 0;
  }

  .beside.whole {
    position: static;
    grid-template-rows: minmax(0, 1fr);
    height: 100%;
  }

  .beside__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    min-height: var(--space-6);
  }

  .beside__top p {
    min-width: 0;
    margin: 0;
    overflow: hidden;
    font-size: var(--text-sm);
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--color-text-secondary);
  }

  .beside__sizes {
    display: inline-flex;
    flex: none;
    padding: var(--space-0-5);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background-color: var(--color-surface);
  }

  .beside__sizes button {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--space-9);
    padding-inline: var(--space-3);
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: var(--text-sm);
    cursor: pointer;
  }

  .beside__sizes button[aria-pressed='true'] {
    background-color: var(--color-surface-secondary);
    color: var(--color-text);
    font-weight: var(--font-medium);
  }

  .beside__room {
    position: relative;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    min-height: 0;
    overflow: hidden;
  }

  iframe {
    flex: none;
    border: 0;
    border-radius: var(--radius-lg);
    box-shadow: 0 0 0 var(--border-width) var(--color-border);
    background-color: var(--color-surface-secondary);
    transform-origin: top center;
    transition: var(--transition-opacity);
  }

  .whole iframe {
    border-radius: 0;
    box-shadow: none;
  }

  @media (--below-md) {
    .beside {
      scroll-margin-top: calc(var(--maker-top, 0px) + var(--space-2));
    }

    .beside__top {
      padding-inline: var(--space-3);
    }

    iframe {
      border-radius: 0;
      box-shadow: none;
    }
  }

  iframe[data-wait] {
    opacity: 0.2;
  }

  .beside__lost {
    position: absolute;
    inset: 0;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: var(--space-4);
    padding: var(--space-6);
    background-color: var(--color-background);
    text-align: center;
  }

  .beside__lost p {
    margin: 0;
    color: var(--color-text);
  }

  .beside__lost > button {
    min-height: var(--space-11);
    padding-inline: var(--space-4);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background-color: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    cursor: pointer;
  }

  button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }
</style>
