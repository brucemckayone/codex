<!--
  The inside of a portal (Codex-4mxee.11.1; prototype H round P8): a page of
  its own, at the portal's member address. It replaces "Your journey" and the
  in-course player. One portal per page: another portal's inside starts
  afresh (its world, its path, its done line).
-->
<script lang="ts">
  import PortalInside from '$lib/components/portal-inside/PortalInside.svelte';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();

  /** The same for today's page and for a look's. */
  const opened = $derived({
    course: data.course,
    dashboard: data.dashboard,
    view: data.view,
    nextRead: data.nextRead,
    viewRead: data.viewRead,
    about: data.about,
    now: data.now,
    orgId: data.org?.id ?? null,
    backHref: '/',
  });
</script>

<svelte:head>
  <title>{data.course.title} · Your portal</title>
</svelte:head>

{#key data.course.id}
  {#if data.drawn}
    <data.drawn.Page {...opened} />
  {:else}
    <PortalInside {...opened} />
  {/if}
{/key}
