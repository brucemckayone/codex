<!-- One of the pages in its shell, as the routes put them together. -->
<script lang="ts">
  import Check from '../Check.svelte';
  import Forgotten from '../Forgotten.svelte';
  import Fresh from '../Fresh.svelte';
  import Join from '../Join.svelte';
  import Shell from '../Shell.svelte';
  import SignIn from '../SignIn.svelte';

  const PAGES = { Check, Forgotten, Fresh, Join, SignIn };
  const { org, which, props }: { org: never; which: keyof typeof PAGES; props: Record<string, unknown> } = $props();
  const Page = $derived(PAGES[which]);
</script>

<Shell {org} look={{ fonts: '/fonts.css', sheets: [] }}>
  <Page {org} {...props as never} />
</Shell>
