<!--
  @component InsideIcon

  The inside of a portal's own small marks (prototype H `kit/portalspace.js`
  IC): back, close, the fold's turn, next and previous, done and again. Drawn
  in the text's colour, hidden from a screen reader (the control says it).
-->
<script lang="ts">
  type Name = 'back' | 'close' | 'down' | 'right' | 'left' | 'check' | 'again' | 'tick';

  const { name }: { name: Name } = $props();
</script>

{#if name === 'tick'}
  <svg class="ins-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="1" d="m5 12.5 4.5 4.5L19 7.5" /></svg>
{:else}
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    {#if name === 'back' || name === 'left'}<path d="m14.5 6-6 6 6 6" />
    {:else if name === 'close'}<path d="M6 6l12 12M18 6 6 18" />
    {:else if name === 'down'}<path d="m6 9.5 6 6 6-6" />
    {:else if name === 'right'}<path d="m9.5 6 6 6-6 6" />
    {:else if name === 'check'}<path d="m5 12.5 4.5 4.5L19 7.5" />
    {:else}<path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4h4" />{/if}
  </svg>
{/if}
