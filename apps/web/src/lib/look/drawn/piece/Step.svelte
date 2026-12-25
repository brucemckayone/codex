<!--
  @component The next step on a piece: one main button, at most one quiet
  second, and a line that says what you get. What it says is `./step`; what a
  press does here is the page's (`onact`). Paying is a form of its own.
-->
<script lang="ts">
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import Buy from '../parts/Buy.svelte';
  import type { Act, Step, Way } from './step';

  interface Props {
    /** Null while it is not known what is open to them. */
    step: Step | null;
    contentId: string;
    /** The piece's own address, for whoever turns back from paying. */
    url: string;
    /** What was asked for is on its way: said, and a second press asks for nothing. */
    busy?: boolean;
    onact: (act: Act, event: MouseEvent) => void;
  }

  const { step, contentId, url, busy = false, onact }: Props = $props();
</script>

{#snippet way(one: Way, look: string)}
  {#if 'href' in one}
    <a class={look} href={one.href}>{one.words}</a>
  {:else if one.act === 'buy'}
    <Buy {contentId} words={one.words} class={look} back={url} />
  {:else}
    {@const { act } = one}
    <button class={look} type="button" aria-disabled={busy} onclick={(event) => !busy && onact(act, event)}>{one.words}</button>
  {/if}
{/snippet}

<div class="st">
  {#each step ? [step] : [] as now}
    {#if now.main || now.second}
      <div class="st__b">
        {#each now.main ? [now.main] : [] as main}{@render way(main, 'dr-btn')}{/each}
        {#each now.second ? [now.second] : [] as second}{@render way(second, 'st__2')}{/each}
      </div>
    {/if}
    {#if now.line === null}
      <p class="st__l" aria-hidden="true"><Skeleton words={30} /></p>
    {:else if now.line}
      <p class="st__l">{now.line}</p>
    {/if}
  {:else}
    <div class="st__b" aria-hidden="true"><Skeleton class="st__wait" width={null} height={null} /></div>
    <p class="st__l" aria-hidden="true"><Skeleton words={24} order={1} /></p>
  {/each}
</div>
