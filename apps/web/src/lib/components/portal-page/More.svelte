<!--
  @component More

  A Read more (or See two more, Read two more): a real button beside what it
  opens, saying what it opens, and the other way once open (Codex-4mxee.10.2;
  prototype H `kit/portalstory.js` moreBtn and wireMore). The page holds its
  chapter as it stands before it opens, and lets go once all is closed
  (`more-context.ts`).
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { getMore } from './more-context';

  interface Props {
    label: string;
    /** What it says while open: "Read less", "Show fewer". */
    alt: string;
    /** The ids of what it opens. */
    controls: string;
    open: boolean;
  }

  let { label, alt, controls, open = $bindable(false) }: Props = $props();

  const more = getMore();
  let button: HTMLButtonElement | undefined = $state();

  async function toggle(): Promise<void> {
    if (!button) return;
    const opening = !open;
    const kept = more.before(button, opening);
    open = opening;
    await tick();
    more.after(button, opening, kept);
  }
</script>

<button
  bind:this={button}
  class="ps-more"
  type="button"
  aria-expanded={open}
  aria-controls={controls}
  data-ps-more
  onclick={toggle}>{open ? alt : label}</button
>
