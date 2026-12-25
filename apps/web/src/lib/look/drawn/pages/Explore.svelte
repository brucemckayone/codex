<!--
  @component Explore, and Watch, Listen and Read, in the drawn look: one page,
  with a kind chosen or none. The same sets as today's pages; only the drawing
  is its own. `../explore/Shown.svelte` is the page once they are in.
-->
<script module lang="ts">
  import sheet from '../styles/explore.css?url';

  export { sheet };
</script>

<script lang="ts">
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { KIND_ROUTES, type KindRoute } from '$lib/kinds/view';
  import type { ExploreData } from '$lib/org-copy/views/explore';
  import Bones from '../explore/Bones.svelte';
  import Shown from '../explore/Shown.svelte';

  interface Props {
    data: ExploreData;
    /** The kind's own place; null for everything. */
    kind: KindRoute | null;
    org: { id: string; slug: string; name: string };
    /** Read the shelves again. */
    again: () => void;
  }

  const { data, kind, org, again }: Props = $props();
  const type = $derived(kind ? KIND_ROUTES[kind] : null);
</script>

<div class="dr-page dr-explore">
  <Awaits value={data.shelves}>
    {#snippet waiting()}<Bones />{/snippet}
    {#snippet children(shelves)}<Shown {shelves} {data} kind={type} {org} {again} />{/snippet}
  </Awaits>
</div>
