<script lang="ts">
  /**
   * Platform layout - provides PlatformHeader, PageContainer, and Footer
   * for all routes under the (platform) group.
   */
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import { beforeNavigate, invalidate } from '$app/navigation';
  import { SidebarRail } from '$lib/components/layout/SidebarRail';
  import { DockBannerHost } from '$lib/components/layout/DockBanner';
  import { MobileBottomNav, MobileBottomSheet } from '$lib/components/layout/MobileNav';
  import CommandPaletteSearch from '$lib/components/search/CommandPaletteSearch.svelte';
  import HealthBanner from '$lib/components/subscription/HealthBanner.svelte';
  import { Footer, PageContainer } from '$lib/components/ui';
  import type { LayoutUser } from '$lib/types';
  import type { LayoutData } from './$types';
  import { getStaleKeys, updateStoredVersions } from '$lib/client/version-manifest';

  const { data, children }: { data: LayoutData; children: Snippet } = $props();

  // A layout loads on every page under it, so the collections and progress
  // sync are read when they are needed, never with it (Codex-4mxee.10.15):
  // the library refreshes when its version moves, and progress sync runs
  // only for someone signed in.
  let progressSync: Promise<typeof import('$lib/collections/progress-sync')> | null = null;

  let searchOpen = $state(false);
  let moreOpen = $state(false);

  const user = $derived<LayoutUser | null>(
    data.user
      ? { name: data.user.name ?? '', email: data.user.email ?? '', image: data.user.image ?? undefined, role: data.user.role }
      : null
  );

  // Reactive staleness check — runs on mount AND whenever data.versions changes.
  // data.versions changes after invalidate('cache:versions') re-runs the server load,
  // which is triggered by the visibilitychange handler below.
  $effect(() => {
    const staleKeys = getStaleKeys(data.versions ?? {});
    if (staleKeys.some((k) => k.includes(':library'))) {
      void import('$lib/collections').then((c) => c.invalidateCollection('library'));
    }
    updateStoredVersions(data.versions ?? {});
  });

  // Flush unsynced playback progress before navigation so server loads see it
  beforeNavigate(() => {
    void progressSync?.then((sync) => sync.forceSync());
  });

  onMount(() => {
    // Re-check KV versions on tab return by re-running the server load.
    // This detects purchases made on another device while this tab was hidden.
    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        void invalidate('cache:versions');
      }
    }
    document.addEventListener('visibilitychange', handleVisibility);

    // Activate progress sync: 30s periodic flush, visibility sync, beforeunload beacon.
    let left = false;
    if (data.user?.id) {
      const userId = data.user.id;
      progressSync ??= import('$lib/collections/progress-sync');
      void progressSync.then((sync) => {
        if (!left) sync.initProgressSync(userId);
      });
    }

    return () => {
      left = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      void progressSync?.then((sync) => sync.cleanupProgressSync());
    };
  });
</script>

<SidebarRail variant="platform" {user} onSearchClick={() => { searchOpen = true; }} />

<div class="platform-layout">
  <main id="main-content">
    <HealthBanner />
    <PageContainer>
      {@render children()}
    </PageContainer>
  </main>

  <Footer />
</div>

<MobileBottomNav
  variant="platform"
  onSearchClick={() => { searchOpen = true; }}
  onMoreClick={() => { moreOpen = true; }}
/>
<MobileBottomSheet bind:open={moreOpen} variant="platform" {user} />
<CommandPaletteSearch scope="platform" bind:open={searchOpen} />
<DockBannerHost />

<style>
  .platform-layout {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    margin-left: var(--space-16);
  }

  @media (--below-md) {
    .platform-layout {
      margin-left: 0;
    }
  }

  main {
    flex: 1;
  }

  @media (--below-md) {
    main {
      padding-bottom: var(--space-20);
    }
  }
</style>
