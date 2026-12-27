<!-- @component The canvas as the shell's test sees it: the notices it is handed. -->
<script lang="ts">
  const { notices = [] }: { notices?: { id: string; message: string }[] } = $props();
  export function scrollToSection(): void {}
</script>

{#each notices as notice (notice.id)}<p data-notice={notice.id}>{notice.message}</p>{/each}
