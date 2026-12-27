<!--
  @component The browser's own bar on a phone takes the page's paper, or its
  dark. Said from the look's frame, so a space without the look keeps the head
  it has. Not in the page as it is sent: the server does not know the theme,
  and a light bar over a dark page would be worse than the browser's own.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { followGround } from './ground-colour';

  let colour = $state('');
  onMount(() => followGround((ground) => (colour = ground)));
</script>

<svelte:head>
  {#if colour}<meta name="theme-color" content={colour} />{/if}
</svelte:head>
