<!--
  @component The phone's dock (below 1024): the four places on glass with a
  rim drawn in ink, a brushed patch behind where they are, and Search as an
  ember beside it. Drawn in, the glass is a bubble round the place they are at
  (the mark, where that is none of the four), and a press opens it again.

  A finger can slide along it and let go on a place. Where everything is comes
  from the styles alone (`dock.css`), so the server's paint needs no measuring.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { claimDockBanner } from '$lib/components/layout/DockBanner';
  import { markedUrl } from '$lib/components/layout/marked-url';
  import { reducedMotion } from '$lib/motion/view-transition';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import Dot from './Dot.svelte';
  import { drawIn } from './draw-in.svelte';
  import { glide } from './glide';
  import Mark from './Mark.svelte';
  import { drawnPlaces, placeAt } from './places';

  interface Props {
    onSearch: () => void;
    searchLabel: string;
    /** Something of this space's is saved: a dot on the Library. */
    saved?: boolean;
    /** A payment needs them: said by the Menu, and shown here once it has left with the top bar. */
    due?: boolean;
  }

  const { onSearch, searchLabel, saved = false, due = false }: Props = $props();
  const uid = $props.id();

  // While it is drawn, a page's banner on a phone is the frame's to show.
  claimDockBanner(() => true);

  const places = drawnPlaces();
  // From the press, not the load: the patch sets off at once.
  const at = $derived(placeAt(places, markedUrl().pathname));

  let bar = $state<HTMLElement | null>(null);
  let was = -1;
  $effect(() => {
    const now = at;
    const tab = now >= 0 ? bar?.querySelectorAll<HTMLElement>('.dr-dock__a')[now] : undefined;
    if (tab && was >= 0 && was !== now && !reducedMotion()) glide(tab, (was - now) * tab.offsetWidth);
    if (now >= 0) was = now;
  });

  // The round ends are lower than the dock. The rim is drawn once and scaled to
  // them, so it needs that as a number, which the styles cannot work out.
  let low = $state<string>();
  $effect(() => {
    const [whole, end] = [bar, bar?.querySelector<HTMLElement>('.dr-dock__open')];
    if (!whole || !end) return;
    const measure = () => {
      if (whole.offsetHeight) low = ((end.offsetHeight + 6) / (whole.offsetHeight + 6)).toFixed(4);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(whole);
    watch.observe(end);
    return () => watch.disconnect();
  });

  // ── Sliding along it ──
  let from: { id: number; x: number } | null = null;
  let under = $state(-1);
  let slid = false;

  function onpointerdown(event: PointerEvent) {
    from = { id: event.pointerId, x: event.clientX };
    slid = false;
    under = -1;
  }
  function onpointermove(event: PointerEvent) {
    if (!from || event.pointerId !== from.id || drawIn.small) return;
    if (!slid && Math.abs(event.clientX - from.x) < 14) return;
    slid = true;
    const tab = document.elementFromPoint(event.clientX, event.clientY)?.closest('.dr-dock__a');
    const n = tab ? [...(bar?.querySelectorAll('.dr-dock__a') ?? [])].indexOf(tab) : -1;
    if (n >= 0) under = n;
  }
  function onpointerup() {
    const to = slid && under >= 0 ? places[under] : null;
    from = null;
    under = -1;
    if (to) void goto(to.href);
  }
  function onpointercancel() {
    from = null;
    slid = false;
    under = -1;
  }
  /** After a slide the browser's own press, where it began and ended on one place, is not a second one. */
  function onclickcapture(event: MouseEvent) {
    if (!slid) return;
    event.preventDefault();
    event.stopPropagation();
    slid = false;
  }

  /** The bubble, reached by the keyboard: open, with the focus on where they are. */
  async function onfocus(event: FocusEvent & { currentTarget: HTMLElement }) {
    if (!event.currentTarget.matches(':focus-visible')) return;
    drawIn.open();
    await tick();
    bar?.querySelectorAll<HTMLElement>('.dr-dock__a')[Math.max(at, 0)]?.focus();
  }
</script>

<nav
  class="dr-dock"
  aria-label={m.drawn_places()}
  data-small={drawIn.small ? '' : undefined}
  data-nowhere={at < 0 ? '' : undefined}
  data-due={due ? '' : undefined}
  style:--low={low}
>
  <i class="dr-dock__ink" aria-hidden="true"></i>
  <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
  <div
    class="dr-dock__bar"
    bind:this={bar}
    style:--i={Math.max(at, 0)}
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    {onpointercancel}
    {onclickcapture}
  >
    <Mark class="dr-dock__mark" />
    {#each places as place, i (place.href)}
      {@const dotted = saved && place.href === '/library'}
      <a
        class="dr-dock__a"
        href={place.href}
        aria-current={i === at ? 'page' : undefined}
        aria-describedby={dotted ? `${uid}-saved` : undefined}
        data-under={i === under ? '' : undefined}
        inert={drawIn.small}
        draggable="false"
      >
        <Icon name={place.icon} /><span>{place.label}</span>
        {#each dotted ? [true] : [] as _ (place.href)}
          <Dot kind="saved" id="{uid}-saved" label={m.frame_badge_saved()} />
        {/each}
      </a>
    {/each}
    <button
      type="button"
      class="dr-dock__open"
      aria-label={m.drawn_dock_open()}
      inert={!drawIn.small}
      onclick={() => drawIn.unfold()}
      {onfocus}
    ></button>
  </div>
  <button type="button" class="dr-dock__find" data-seek="dock" aria-label={searchLabel} onclick={onSearch}>
    <Icon name="search" />
  </button>
</nav>
