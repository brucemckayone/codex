<!-- @component The rings of a portal somebody is in, from its path: the small one for a list, or the large one that leads inside. -->
<script lang="ts">
  import type { PortalPath } from '$lib/for-you/portal-path';
  import Rings from './Rings.svelte';

  interface Props {
    path: PortalPath;
    width: number;
    /** How far they are in the next practice, 0 to 1. */
    at?: number;
  }

  const { path, width, at = 0 }: Props = $props();

  const stages = $derived(
    path.stages.map((stage) => ({
      name: stage.name,
      total: stage.total,
      done: stage.done,
      practices: stage.practices.map((practice) => ({ done: practice.state === 'done' })),
    }))
  );
  const next = $derived.by(() => {
    const at = path.stages.flatMap((stage) => stage.practices).findIndex((p) => p.state === 'next');
    return at < 0 ? null : at + 1;
  });
</script>

<Rings {stages} {width} {next} {at} names={width > 260} numbers whole={!path.next && path.total > 0} />
