<!--
  @component StudioGate

  Around every page of a space's studio: whoever may not open an address goes to
  the dashboard, and the page is never drawn for them. Some pages had no guard
  of their own, so a creator who typed the address of Customers read that there
  are none.

  @prop role      The person's role in the space
  @prop offered   They have an offer of ownership to answer
  @prop children  The page
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { mayOpenStudio } from '$lib/config/studio-access';

  interface Props {
    role: string | undefined;
    offered: boolean;
    children: Snippet;
  }
  const { role, offered, children }: Props = $props();

  const allowed = $derived(mayOpenStudio(page.url.pathname, role, offered));
  $effect(() => {
    if (!allowed) void goto('/studio', { replaceState: true });
  });
</script>

{#if allowed}
  {@render children()}
{/if}
