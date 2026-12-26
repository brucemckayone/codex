<!-- One of the pages in its shell, as the routes put them together. -->
<script lang="ts">
  import type { Component } from 'svelte';
  import type { OrganizationData } from '$lib/types';
  import Check from '../Check.svelte';
  import Forgotten from '../Forgotten.svelte';
  import Fresh from '../Fresh.svelte';
  import Join from '../Join.svelte';
  import Shell from '../Shell.svelte';
  import SignIn from '../SignIn.svelte';

  const PAGES = { Check, Forgotten, Fresh, Join, SignIn };
  const { org, which, props }: { org: Pick<OrganizationData, 'id' | 'slug' | 'name'>; which: keyof typeof PAGES; props: object } = $props();
  // Each is given what its test says: which props those are is the test's to know.
  const Page = $derived(PAGES[which] as Component<{ org: object }>);
</script>

<Shell org={org as OrganizationData} look={{ fonts: '/fonts.css', sheets: [] }}>
  <Page {org} {...props} />
</Shell>
