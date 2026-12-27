<!-- Two things raised over a page, as the app's own are: each says only that it is up, and how to put it down. -->
<script lang="ts">
  import { step, watchSteps } from './step.svelte';

  interface Props {
    /** What is up, by name. */
    up: { sheet: boolean; menu: boolean };
  }
  const { up }: Props = $props();
  watchSteps();
  step(() => up.sheet, () => (up.sheet = false));
  step(() => up.menu, () => (up.menu = false));
</script>
