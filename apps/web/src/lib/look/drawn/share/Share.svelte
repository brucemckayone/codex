<!--
  @component The share drawer: what the other person will see, and the ways to
  send it. It comes up from the foot under 64rem and stands in the middle of a
  wider window. Its shape is chosen as it opens, and it keeps it.

  It reads nothing itself: `shared` is all it knows. Nothing is loaded from
  anybody and nobody is told anything until a way is pressed.
-->
<script lang="ts">
  import * as Dialog from '$lib/components/ui/Dialog';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import Sheet from '../parts/Sheet.svelte';
  import { step } from '../parts/step.svelte';
  import Inside from './Inside.svelte';
  import type { Shared } from './shared';
  import { SHEET } from './sheet';
  import { whatWord } from './words';

  interface Props {
    shared: Shared;
    open: boolean;
  }

  let { shared, open = $bindable() }: Props = $props();

  const narrow = matchMedia('(max-width: 63.99rem)').matches;
  /** Over a page that is dark whatever the theme: a portal's inside, a recording's. */
  const dark = document.querySelector('.org-layout[data-ground="dark"]') !== null;
  const title = $derived(m.drawn_share_this({ what: whatWord(shared.kind) }));
  const close = () => (open = false);
  // Back puts it away. The Sheet makes its own step.
  step(() => !narrow && open, close);
</script>

<svelte:head><link rel="stylesheet" href={SHEET.href} /></svelte:head>

{#if narrow}
  <Sheet bind:open {title} {dark}><Inside {shared} onclose={close} /></Sheet>
{:else}
  <Dialog.Root bind:open>
    <Dialog.Content maxWidth="54rem" maxHeight="92vh" flush closeButton={false} surface="base" overlay="dark">
      <Dialog.Header>
        <div class="dr-over shr-t" class:in-dark={dark}>
          <Dialog.Title class="shr-h">{title}</Dialog.Title>
          <button type="button" aria-label={m.common_close()} onclick={close}><Icon name="close" /></button>
        </div>
      </Dialog.Header>
      <Dialog.Body>
        <div class="dr-over shr-in" class:in-dark={dark}><Inside {shared} onclose={close} /></div>
      </Dialog.Body>
    </Dialog.Content>
  </Dialog.Root>
{/if}
