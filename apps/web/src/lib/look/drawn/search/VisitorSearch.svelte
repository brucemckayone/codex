<!-- @component Search, for somebody who has not joined: the same screen (`./Search`), and what it says to them. -->
<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import Search from './Search.svelte';

  let { open = $bindable(false), ...rest }: ComponentProps<typeof Search> = $props();
</script>

<Search bind:open {...rest} visitor />
