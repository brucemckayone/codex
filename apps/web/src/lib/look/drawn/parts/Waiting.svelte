<!--
  @component What stands where a part is still being read, so nothing moves
  when it arrives. It is made of the part's own bones (the same row, card,
  line and head, by the same classes) with grey words and pictures in them, so
  it is the part's size at every width, and stays so when the part changes.
  Drawn only inside `Awaits`, which decides when a wait is long enough to be
  shown at all.

  `count` is how many are likely: the part itself is not in yet.
-->
<script lang="ts">
  import { Skeleton } from '$lib/components/ui/Skeleton';

  type Shape = 'cards' | 'carry' | 'picked' | 'new' | 'topics' | 'gates' | 'band';
  interface Props {
    shape?: Shape;
    count?: number;
  }

  const { shape = 'cards', count = 4 }: Props = $props();

  /** The part it stands for: its own class, its heading's level, and what its head has. */
  const PART: Record<Shape, { name: string; level: 2 | 3; link?: true; lead?: true }> = {
    cards: { name: 'card-row', level: 3, link: true },
    carry: { name: 'card-row', level: 2, link: true },
    picked: { name: 'card-row fy-picked', level: 3 },
    new: { name: 'card-row fy-new', level: 2, link: true },
    topics: { name: 'card-row fy-topics', level: 3, link: true },
    gates: { name: 'card-row fy-gates', level: 3, link: true, lead: true },
    band: { name: 'fy-portal', level: 2, link: true },
  };
  const part = $derived(PART[shape]);
  const each = $derived(Array.from({ length: count }, (_, i) => i));
  /** Three picks or more are tall, three across; fewer are wide, two across. */
  const tall = $derived(shape === 'picked' && count > 2);
  const cols = $derived(shape === 'picked' ? (tall ? 3 : 2) : 4);
  /** Letters in a title: one in four runs to a second line, and the row is as tall as its tallest. */
  const letters = (i: number) => (i % 4 === 1 ? 34 : 17);
</script>

{#snippet picture(name: string, i: number)}
  <span class="ink-edge {name}"><Skeleton width="100%" height="100%" order={i} /></span>
{/snippet}

<div class="dr-wait dr-wait--{shape} {part.name}" aria-hidden="true">
  <div class="row__h">
    <svelte:element this={`h${part.level}`}><Skeleton words={12} /></svelte:element>
    <span class="row__s"></span>
    {#if part.link}<span class="row__m"><Skeleton words={9} /></span>{/if}
    {#if part.lead}<p><Skeleton words={52} /></p>{/if}
  </div>

  {#if shape === 'new'}
    <ul class="list">
      {#each each as i (i)}
        <li class="it">
          <span class="it__a">
            {@render picture('it__p', i)}
            <span class="it__w">
              <b class="it__t"><Skeleton words={letters(i)} order={i} /></b>
              <span class="it__m"><Skeleton words={24} order={i} /></span>
            </span>
          </span>
        </li>
      {/each}
    </ul>
  {:else if shape === 'topics'}
    <ul>
      {#each each as i (i)}
        <li>
          <span class="fy-t">
            {@render picture('fy-t__p', i)}
            <span><b><Skeleton words={11} order={i} /></b><small><Skeleton words={8} order={i} /></small></span>
          </span>
        </li>
      {/each}
    </ul>
  {:else if shape === 'gates'}
    <ul>
      {#each each as i (i)}
        <li>
          <span class="px">
            <span class="px__p"><Skeleton class="dr-eng" width={null} height={null} order={i} /></span>
            <span class="px__w">
              <svelte:element this={`h${part.level + 1}`}><Skeleton words={16} order={i} /></svelte:element>
              <span class="px__l"><Skeleton words={44} order={i} /></span>
              <span class="px__n"><Skeleton words={26} order={i} /><b><Skeleton words={15} order={i} /></b></span>
              <span class="px__go"><Skeleton words={12} order={i} /></span>
            </span>
          </span>
        </li>
      {/each}
    </ul>
  {:else if shape === 'band'}
    <div class="ps-box"><div class="ps-b dr-wait__band"><Skeleton width="100%" height="100%" /></div></div>
  {:else}
    <ul class="row__r" style:--cols={cols}>
      {#each each as i (i)}
        <li>
          <div class="cd cd--{tall ? 'tall' : 'wide'}">
            {@render picture('cd__p', i)}
            {#if shape === 'carry'}<span class="cd__at"><i class="ink-line dr-wait__line"></i></span>{/if}
            <div class="cd__t"><Skeleton words={letters(i)} order={i} /></div>
            <span class="cd__m"><Skeleton words={13} order={i} /></span>
          </div>
          {#if shape === 'picked'}<span class="fy-v dr-wait__verb"><Skeleton words={18} order={i} /></span>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>
