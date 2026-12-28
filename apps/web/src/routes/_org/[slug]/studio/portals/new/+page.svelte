<!-- A new portal: only its name. Its first stage is what comes next. -->
<script lang="ts">
  import { goto } from '$app/navigation';
  import NewPortal from '$lib/components/studio/portal-maker/NewPortal.svelte';
  import { portalHref } from '$lib/portal-maker/row-words';
  import { makePortal } from '$lib/remote/portal-maker.remote';
  import * as m from '$paraglide/messages';

  const { data } = $props();
</script>

<svelte:head>
  <title>{m.portal_maker_new_title()} | {data.org.name}</title>
</svelte:head>

<!-- Back from the portal is the list, not this question again. -->
<NewPortal
  org={data.org}
  make={(title) => makePortal(title)}
  onmade={({ id }) => void goto(portalHref(id), { replaceState: true })}
/>
