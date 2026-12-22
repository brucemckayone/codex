<!--
  Test-only stub for a control that stores something at once (a picture, a
  film): one button that calls the `onsaved` the rail hands it, so the rail
  suite can prove the rail wires each such control to its preview reload.
  Named `*.test.svelte` (a fixture) so the vitest include globs never collect it.
-->
<script lang="ts">
  const { onsaved }: { onsaved?: () => void } = $props();
</script>

<button type="button" data-testid="stub-saved" onclick={() => onsaved?.()}>stored</button>
