<!-- @component A section's panel as the shell's test sees it: the note it is handed. -->
<script lang="ts">
  const { drawnNote = null }: { drawnNote?: string | null } = $props();
</script>

<p data-stub="inspector">{drawnNote ?? ''}</p>
