<!--
  @component SearchScreenHost

  The search screen's place in the frame, without its code (Codex-4mxee.10.18
  step 6; owner 2026-12-19: "load search in the background"). The screen
  (`SearchScreen`, about 31 kB) was in every place's first script; it is read
  here instead:

  - once the page has settled (`inBackground`: after the load, at an idle
    moment; not where a look asks for it only when it is wanted), and
  - at once when a Search button is pointed at, focused or pressed, or a key
    that opens it is typed,

  so it is nearly always in before it is asked for. It is drawn shut only
  once a Search button is near (pointed at, focused or pressed down on), not
  on every place: shut, it is 63 elements the page never shows, and each
  style pass walked them (step 9). Asked for first, it waits as the shared wait does
  (`Awaits`): its frame (`SearchScreenSkeleton`) comes in once the wait
  outlasts its threshold, and becomes the screen. The press it was opened by
  is handed on (`early`), so it starts where that button says ("Search
  everything") and grows out of it, unless its frame already stood. A read
  that fails closes it; the next press reads again.

  Nothing opens it on a page's first load: no route or parameter does, and
  SvelteKit gives the first page no history state (`page.state.frame`). An
  org's look may bring a screen of its own, and one that keeps a search in the
  address opens at it (`motion`, `./search-motion`).
-->
<script lang="ts" module>
  /** The screen itself (its module's component: a module is no value to wait on). */
  type Screen = (typeof import('./SearchScreen.svelte'))['default'];

  // Read once for the whole visit: a page's frame is drawn again on each move.
  let screen: Screen | null = null;
  let reading: Promise<Screen> | null = null;
  /** Whose that is: a look's own, or, with none, today's. */
  let whose: SearchMotion['screen'];
</script>

<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { inBackground } from '$lib/utils/in-background';
  import SearchScreenSkeleton from './SearchScreenSkeleton.svelte';
  import type { SearchMotion } from './search-motion';
  import { type EarlyPress, SEARCH_BUTTONS, opensSearch, shownSearchButton } from './search-open';

  interface Props {
    open?: boolean;
    org: { id: string; slug: string; name: string };
    /** A result or a topic is about to open its page: the step stays under it. */
    onleave?: () => void;
    /** A look's own way out of the button and back into it. */
    motion?: SearchMotion;
  }

  let { open = $bindable(false), org, onleave, motion }: Props = $props();

  const its = untrack(() => motion?.screen);
  if (its !== whose) {
    whose = its;
    screen = null;
    reading = null;
  }
  let have = $state.raw(screen);
  /** A Search button has been near: from then on the screen is drawn, shut or open. */
  let near = $state(false);
  /** The press made before the screen was drawn: it never saw it. */
  let early = $state.raw<EarlyPress | null>(null);
  const wide = new MediaQuery('(min-width: 64rem)');

  /** The screen's code, read once; a failed read closes it, and is asked again. */
  function want(): Promise<Screen> {
    reading ??= (its?.() ?? import('./SearchScreen.svelte').then((read) => read.default)).then(
      (read) => {
        screen = read;
        have = read;
        return read;
      },
      (error: unknown) => {
        reading = null;
        open = false;
        throw error;
      }
    );
    return reading;
  }

  const warm = () => void want().catch(() => {});

  untrack(() => motion)?.onSought?.(() => {
    near = true;
    open = true;
  });

  // Once the page has settled.
  onMount(() => {
    if (have || motion?.onlyWhenAsked) return;
    return inBackground(warm);
  });

  // Until it is drawn: a Search button pointed at, focused or pressed down
  // on reads it and draws it, the press that opens it (its click, which the
  // button's own handler follows) is kept for it, and a key that opens it
  // opens it here, and Esc closes it (once it is drawn, it does both).
  $effect(() => {
    if (have && near) return;
    const button = (event: Event) =>
      event.target instanceof Element ? event.target.closest(SEARCH_BUTTONS) : null;
    const nearButton = (event: Event) => {
      if (!button(event)) return;
      near = true;
      warm();
    };
    const press = (event: Event) => {
      const el = button(event);
      if (!el) return;
      early = { el, at: performance.now() };
      near = true;
      warm();
    };
    const key = (event: KeyboardEvent) => {
      // Esc closes its frame as it closes the screen.
      if (open && event.key === 'Escape') {
        event.preventDefault();
        open = false;
        return;
      }
      if (open || !opensSearch(event) || event.repeat) return;
      event.preventDefault();
      early = { el: shownSearchButton(wide.current), at: performance.now() };
      near = true;
      warm();
      open = true;
    };
    const capture = { capture: true, passive: true } as const;
    window.addEventListener('pointerover', nearButton, capture);
    window.addEventListener('focusin', nearButton, capture);
    window.addEventListener('pointerdown', nearButton, capture);
    window.addEventListener('click', press, capture);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerover', nearButton, capture);
      window.removeEventListener('focusin', nearButton, capture);
      window.removeEventListener('pointerdown', nearButton, capture);
      window.removeEventListener('click', press, capture);
      window.removeEventListener('keydown', key);
    };
  });
</script>

{#if (have && near) || open}
  <Awaits value={have ?? want()}>
    {#snippet waiting()}<SearchScreenSkeleton />{/snippet}
    {#snippet children(Screen)}
      <Screen {org} bind:open {onleave} early={open ? early : null} {motion} />
    {/snippet}
  </Awaits>
{/if}
