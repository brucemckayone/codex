<!--
  @component A list that may be long: the first 24, then 24 more at a press.
  How far they went is kept for that address, so Back finds the same list. The
  first of the new ones has the focus.

  `heading` names the stretch an item is in ("This week"): it stands once,
  over all of them that follow each other.
-->
<script lang="ts" generics="T">
  import { type Snippet, tick } from 'svelte';
  import { page } from '$app/state';
  import { reducedMotion } from '$lib/motion/view-transition';
  import * as m from '$paraglide/messages';
  import { shownOf, showUpTo, stretchesOf } from './long-list.svelte';

  interface Props {
    items: readonly T[];
    key: (item: T) => string;
    /** One line: an `<li>`. A card in it says its own `data-id`, and the `<li>` then has none. */
    line: Snippet<[T]>;
    /** Its own on the page, where an address has more than one. */
    name?: string;
    heading?: (item: T) => string | null;
    first?: number;
    step?: number;
    class?: string;
    /** The heading over a stretch. */
    level?: 2 | 3 | 4;
  }

  const { items, key, line, name = '', heading, first = 24, step = 24, class: className = 'list', level = 3 }: Props = $props();

  const id = $derived(`${name}|${page.url.pathname}${page.url.search}`);
  const count = $derived(shownOf(id, items.length, first));
  const stretches = $derived(stretchesOf(items.slice(0, count), heading));
  const more = $derived(Math.min(step, items.length - count));

  let root = $state<HTMLElement>();

  async function further() {
    const from = count;
    showUpTo(id, count + step);
    await tick();
    const come = [...(root?.querySelectorAll<HTMLElement>(':scope > ul > li') ?? [])].slice(from);
    come[0]?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
    if (reducedMotion()) return;
    come.slice(0, 12).forEach((item, i) => {
      item.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: i * 18, fill: 'backwards' });
    });
  }
</script>

<div class="fl-long" bind:this={root}>
  {#each stretches as stretch, i (`${stretch.heading}-${i}`)}
    {#if stretch.heading}<svelte:element this={`h${level}`} class="fl-un">{stretch.heading}</svelte:element>{/if}
    <ul class={className}>
      {#each stretch.items as item (key(item))}
        {@render line(item)}
      {/each}
    </ul>
  {/each}
</div>
{#if more > 0}
  <p class="fl-m">
    <button type="button" onclick={further}><span class="ink-under">{m.drawn_filter_more({ count: String(more) })}</span></button>
    <small>{m.drawn_filter_of({ shown: String(count), total: String(items.length) })}</small>
  </p>
{/if}
