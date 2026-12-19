<!--
  @component SearchScreenHost

  The search screen's place in the frame, without its code (Codex-4mxee.10.18
  step 6; owner 2026-12-19: "load search in the background"). The screen
  (`SearchScreen`, about 31 kB) was in every place's first script; it is read
  here instead:

  - once the page has settled (an idle moment; Safari has none, so a moment
    after the load), and
  - at once when a Search button is pointed at, focused or pressed, or a key
    that opens it is typed,

  so it is nearly always in before it is asked for, and drawn shut, as the
  frame drew it before. Asked for first, it waits as the shared wait does
  (`Awaits`): its frame (`SearchScreenSkeleton`) comes in once the wait
  outlasts its threshold, and becomes the screen. The press it was opened by
  is handed on (`early`), so it starts where that button says ("Search
  everything") and grows out of it, unless its frame already stood. A read
  that fails closes it; the next press reads again.

  Nothing opens it on a page's first load: no route or parameter does, and
  SvelteKit gives the first page no history state (`page.state.frame`).
-->
<script lang="ts" module>
  /** The screen itself (its module's component: a module is no value to wait on). */
  type Screen = (typeof import('./SearchScreen.svelte'))['default'];

  // Read once for the whole visit: a page's frame is drawn again on each move.
  let screen: Screen | null = null;
  let reading: Promise<Screen> | null = null;
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import SearchScreenSkeleton from './SearchScreenSkeleton.svelte';
  import { type EarlyPress, SEARCH_BUTTONS, opensSearch, shownSearchButton } from './search-open';

  interface Props {
    open?: boolean;
    org: { id: string; slug: string; name: string };
    /** A result or a topic is about to open its page: the step stays under it. */
    onleave?: () => void;
  }

  let { open = $bindable(false), org, onleave }: Props = $props();

  let have = $state.raw(screen);
  /** The press made before the screen was in: it never saw it. */
  let early = $state.raw<EarlyPress | null>(null);
  const wide = new MediaQuery('(min-width: 64rem)');

  /** The screen's code, read once; a failed read closes it, and is asked again. */
  function want(): Promise<Screen> {
    reading ??= import('./SearchScreen.svelte').then(
      (read) => {
        screen = read.default;
        have = read.default;
        return read.default;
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

  // Once the page has settled.
  onMount(() => {
    if (have) return;
    let idle: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settled = () => {
      if (typeof requestIdleCallback === 'function') idle = requestIdleCallback(warm, { timeout: 2000 });
      else timer = setTimeout(warm, 1000);
    };
    if (document.readyState === 'complete') settled();
    else window.addEventListener('load', settled, { once: true });
    return () => {
      window.removeEventListener('load', settled);
      if (idle !== undefined) cancelIdleCallback(idle);
      clearTimeout(timer);
    };
  });

  // Until it is in: a Search button pointed at, focused or pressed down on
  // reads it, the press that opens it (its click, which the button's own
  // handler follows) is kept for it, and a key that opens it opens it here,
  // and Esc closes it (once it is in, it does both).
  $effect(() => {
    if (have) return;
    const button = (event: Event) =>
      event.target instanceof Element ? event.target.closest(SEARCH_BUTTONS) : null;
    const near = (event: Event) => {
      if (button(event)) warm();
    };
    const press = (event: Event) => {
      const el = button(event);
      if (!el) return;
      early = { el, at: performance.now() };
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
      warm();
      open = true;
    };
    const capture = { capture: true, passive: true } as const;
    window.addEventListener('pointerover', near, capture);
    window.addEventListener('focusin', near, capture);
    window.addEventListener('pointerdown', near, capture);
    window.addEventListener('click', press, capture);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerover', near, capture);
      window.removeEventListener('focusin', near, capture);
      window.removeEventListener('pointerdown', near, capture);
      window.removeEventListener('click', press, capture);
      window.removeEventListener('keydown', key);
    };
  });
</script>

{#if have || open}
  <Awaits value={have ?? want()}>
    {#snippet waiting()}<SearchScreenSkeleton />{/snippet}
    {#snippet children(Screen)}
      <Screen {org} bind:open {onleave} early={open ? early : null} />
    {/snippet}
  </Awaits>
{/if}
