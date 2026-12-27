<!-- The search screen between the frame's own buttons, as the org layout stands it: its bar's Search opens it, and so does the sidebar's. -->
<script lang="ts">
  import type SearchScreen from '../SearchScreen.svelte';
  import type { SearchMotion } from '../search-motion';

  interface Props {
    /** Which screen: today's, or a look's. */
    Screen: typeof SearchScreen;
    motion?: SearchMotion;
    onleave?: () => void;
  }

  const { Screen, motion, onleave }: Props = $props();
  let open = $state(false);

  /** Back and Forward, which the layout follows. */
  export function step(next: boolean) {
    open = next;
  }
</script>

<button type="button" class="action-bar__search" onclick={() => (open = true)}>Search</button>
<button type="button" class="rail-search-btn" onclick={() => (open = true)}>Search everything</button>
<output>{open ? 'open' : 'shut'}</output>
<Screen bind:open org={{ id: 'org-1', slug: 'bones', name: 'Bones' }} {motion} {onleave} />
