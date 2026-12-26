<!--
  @component The way in, for somebody who is not. A stranger makes an account
  and comes back to this page; somebody signed in joins here, in one press.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { toast } from '$lib/components/ui/Toast';
  import { joinSpace } from '$lib/piece/join';
  import * as m from '$paraglide/messages';
  import { topOfAnotherPage } from './another-page';

  interface Props {
    orgId: string;
    signedIn: boolean;
    /** Where a stranger goes. */
    href: string;
    /** In the Menu, once they have joined: what shuts it. */
    onpress?: () => void;
    /** In the Menu, for a stranger: its own way of following a link. */
    onfollow?: (event: MouseEvent) => void;
    /** The space's own words for it. */
    words?: string;
    /** Drawn another way, by whoever asks. */
    class?: string;
    children?: Snippet;
  }

  const { orgId, signedIn, href, onpress, onfollow, words = m.drawn_visit_join(), class: className = 'dr-btn', children }: Props = $props();
  let busy = $state(false);

  async function join() {
    if (busy) return;
    busy = true;
    const turning = topOfAnotherPage();
    const joined = await joinSpace(orgId).finally(() => (busy = false));
    if (!joined) {
      turning.forget();
      toast.error(m.offline_could_not_reach());
      return;
    }
    if (!onpress) return;
    onpress();
    turning.menuShuts();
  }
</script>

{#snippet inside()}{#if children}{@render children()}{:else}{words}{/if}{/snippet}

{#if signedIn}
  <button class={className} type="button" aria-disabled={busy} onclick={join}>{@render inside()}</button>
{:else}
  <a class={className} {href} onclickcapture={onfollow}>{@render inside()}</a>
{/if}
