<!--
  @component A list with its filter: from 1024 the choices are a column at its
  right, which stays by them as the list goes by; below that they come up in a
  sheet, whose button says what it will show. `./filter.svelte.ts` says how a
  page puts it together.
-->
<script lang="ts">
  import { type Snippet, untrack } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { reducedMotion } from '$lib/motion/view-transition';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import Sheet from '../parts/Sheet.svelte';
  import { carry, type Go } from './carry';
  import Choices from './Choices.svelte';
  import type { ChoiceGroup, Filter } from './filter.svelte';

  interface Props {
    filter: Filter;
    groups: readonly ChoiceGroup[];
    /** The address with nothing chosen; null when nothing is. */
    clear: string | null;
    /** What the sheet's button says: "Show 5 films". */
    show: string;
    /** There is something to show. */
    some: boolean;
    /** Each choice takes the place of the page before it in history. */
    replace?: boolean;
    /** The finding line: opened from low on the screen, it comes up with it. */
    line?: HTMLElement | null;
    /** The page goes to each address itself (`./carry`). Without it they are links. */
    go?: Go;
    /** The list. */
    children: Snippet;
  }

  const { filter, groups, clear, show, some, replace = false, line = null, go, children }: Props = $props();

  /** Something was chosen in the sheet already: what comes after takes its place. */
  let sat = $state(false);
  $effect(() => {
    if (!filter.sheet) sat = false;
  });
  // Back puts the sheet down with what was chosen (`../parts/step.svelte`), and
  // the one after takes the choices off. To another page, it goes with this one.
  afterNavigate(({ type }) => {
    if (type === 'popstate') filter.lower();
  });

  /** Under the finding line where that stays at the top, else just clear of the edge. */
  function under(aside: HTMLElement) {
    const above = line;
    const measure = () => {
      const stays = above && getComputedStyle(above).position === 'sticky';
      aside.style.setProperty('--fl-top', `${stays ? above.offsetHeight : 12}px`);
    };
    measure();
    const by = untrack(filter.wasPressed);
    if (by) comeUp(aside);
    // The column comes after the whole list. By keyboard that is every card on
    // the way to a choice, so they begin among the choices; Escape goes back.
    if (by === 'keys') aside.querySelector<HTMLElement>('.fl__g a')?.focus({ preventScroll: true });
    if (!above) return;
    const watch = new ResizeObserver(measure);
    watch.observe(above);
    return () => watch.disconnect();
  }

  /** Pressed open low on the screen it is no use below the edge: the finding line comes to the top with it. */
  function comeUp(aside: HTMLElement) {
    aside.classList.add('is-new');
    if (!line || aside.getBoundingClientRect().top <= window.innerHeight * 0.4) return;
    window.scrollTo({
      top: window.scrollY + line.getBoundingClientRect().top - 1,
      behavior: reducedMotion() ? 'instant' : 'smooth',
    });
  }

  /** Clear goes as it is pressed: the focus stays among the choices. */
  function toChoices(event: MouseEvent & { currentTarget: HTMLElement }, href: string) {
    const box = event.currentTarget.closest('.fl, [role="dialog"]');
    box?.querySelector<HTMLElement>('.fl__g a')?.focus({ preventScroll: true });
    carry(event, href, go);
  }

  /** Its own button: a layer over a page that has a filter too is not the only one. */
  const buttonOf = () =>
    document.querySelector<HTMLElement>(`[data-filters][aria-controls="fl-${filter.name}"]`);
  function shut() {
    const button = buttonOf();
    filter.shut();
    button?.focus({ preventScroll: true });
  }
  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    shut();
  }
</script>

{#snippet clearLink(step: boolean)}
  {#if clear}
    <a
      class="ink-under"
      href={clear}
      data-sveltekit-noscroll
      data-sveltekit-keepfocus
      data-sveltekit-replacestate={step ? undefined : ''}
      onclick={(event) => toChoices(event, clear)}
    >{m.yl_clear()}</a>
  {/if}
{/snippet}

<div class="fl-g" data-open={filter.column ? '' : undefined}>
  <div class="fl-g__list">{@render children()}</div>
  {#if filter.column}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions (Escape puts it away, from anything in it) -->
    <aside class="fl" id="fl-{filter.name}" aria-label={m.yl_filters()} {onkeydown} {@attach under}>
      <div class="fl__t">
        <h2>{m.yl_filters()}</h2>
        {@render clearLink(!replace)}
        <button type="button" aria-label={m.common_close()} onclick={shut}><Icon name="close" /></button>
      </div>
      <div class="fl__in"><Choices {groups} {replace} {go} /></div>
    </aside>
  {/if}
</div>

<Sheet bind:open={() => filter.sheet, (open) => open || filter.lower()} title={m.yl_filters()}>
  {#snippet top()}{@render clearLink(!replace && !sat)}{/snippet}
  <Choices {groups} replace={replace || sat} onchoose={() => (sat = true)} {go} />
  {#snippet foot()}
    <button class="dr-btn" type="button" disabled={!some} onclick={filter.lower}>{show}</button>
  {/snippet}
</Sheet>
