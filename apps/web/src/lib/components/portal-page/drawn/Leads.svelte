<!--
  @component Leads

  What the guide is, and that they lead: "Somatic guide. Leads you through."
  Their role is the creator's own word, so it is marked by itself (`data-word`);
  the rest is ours.

  @prop {string | null} role
-->
<script lang="ts">
  const { role }: { role: string | null } = $props();
</script>

{#if role}<span data-word="guide.role">{role}</span>{'. '}{/if}Leads you through.
