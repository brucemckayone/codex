<script lang="ts">
  import type { ForYouData } from '$lib/for-you/types';

  const { user }: {
    data: ForYouData;
    org: { id: string; slug: string; name: string };
    user: { name: string | null } | null;
  } = $props();
</script>

<h1>{user?.name}</h1>
