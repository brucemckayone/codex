<!--
  A page for a walk to live in: createWalk follows a component's life, so its
  tests make it inside one and are handed what it answered.
-->
<script lang="ts">
  import { createWalk, type Walk, type WalkEvents, type WalkOpened } from '../walk.svelte';

  const props: WalkOpened & { events?: WalkEvents; give: (walk: Walk) => void } = $props();
  const walk = createWalk(props, props.events);
  props.give(walk);
</script>

<p>{walk.path.done} of {walk.path.total}</p>
