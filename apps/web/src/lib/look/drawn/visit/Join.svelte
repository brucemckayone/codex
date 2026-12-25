<!--
  @component The way in, for somebody who is not. A stranger makes an account
  and comes back to this page; somebody signed in joins here, in one press.
-->
<script lang="ts">
  import { toast } from '$lib/components/ui/Toast';
  import { joinSpace } from '$lib/piece/join';
  import * as m from '$paraglide/messages';

  interface Props {
    orgId: string;
    signedIn: boolean;
    /** Where a stranger goes. */
    href: string;
    onpress?: () => void;
  }

  const { orgId, signedIn, href, onpress }: Props = $props();
  let busy = $state(false);

  async function join() {
    if (busy) return;
    busy = true;
    const joined = await joinSpace(orgId).finally(() => (busy = false));
    if (!joined) toast.error(m.offline_could_not_reach());
    else onpress?.();
  }
</script>

{#if signedIn}
  <button class="dr-btn" type="button" aria-disabled={busy} onclick={join}>{m.drawn_visit_join()}</button>
{:else}
  <a class="dr-btn" {href} onclick={onpress}>{m.drawn_visit_join()}</a>
{/if}
