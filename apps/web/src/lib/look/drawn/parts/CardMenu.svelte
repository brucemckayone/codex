<!--
  @component The little menu of a card on Carry on: about it, take it off, I
  have finished it. One at a time, over the page and never cut by its row;
  Escape and a press elsewhere close it and hand the focus back.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import * as m from '$paraglide/messages';
  import Icon from './Icon.svelte';

  interface Props {
    title: string;
    detailsHref: string;
    onRemove: () => void;
    onFinish: () => void;
  }

  const { title, detailsHref, onRemove, onFinish }: Props = $props();
  const uid = $props.id();

  let open = $state(false);
  let spot = $state({ left: 0, top: 0 });
  let dots = $state<HTMLButtonElement>();
  let sheet = $state<HTMLDivElement>();

  async function show() {
    open = true;
    await tick();
    if (!dots || !sheet) return;
    sheet.showPopover?.();
    // Under the dots, inside the window; above them where there is no room.
    const at = dots.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = sheet;
    const below = at.bottom + 4;
    spot = {
      left: Math.max(12, Math.min(innerWidth - w - 12, at.right - w)),
      top: below + h + 90 > innerHeight ? Math.max(8, at.top - h - 4) : below,
    };
    sheet.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
  }

  function hide(back = false) {
    if (!open) return;
    open = false;
    if (back) dots?.focus({ preventScroll: true });
  }

  function act(run: () => void) {
    hide(true);
    run();
  }

  function keys(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      event.preventDefault();
      return hide(true);
    }
    if (event.key === 'Tab') return hide(true);
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const all = [...(sheet?.querySelectorAll<HTMLElement>('a, button') ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    all.at((i + (event.key === 'ArrowDown' ? 1 : -1)) % all.length)?.focus();
  }

  // A press elsewhere, or the page moving under it, puts it away.
  $effect(() => {
    if (!open) return;
    const elsewhere = (event: Event) => {
      const to = event.target;
      if (to instanceof Node && (sheet?.contains(to) || dots?.contains(to))) return;
      hide();
    };
    addEventListener('pointerdown', elsewhere, true);
    addEventListener('scroll', elsewhere, true);
    return () => {
      removeEventListener('pointerdown', elsewhere, true);
      removeEventListener('scroll', elsewhere, true);
    };
  });
</script>

<button
  class="cd__more"
  type="button"
  bind:this={dots}
  aria-haspopup="menu"
  aria-expanded={open}
  aria-controls={open ? `${uid}-menu` : undefined}
  aria-label={m.for_you_card_more({ title })}
  onclick={() => (open ? hide(true) : void show())}
>
  <Icon name="more" />
</button>
{#if open}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div
    class="cmenu"
    id="{uid}-menu"
    role="menu"
    popover="manual"
    aria-label={title}
    bind:this={sheet}
    style:left="{spot.left}px"
    style:top="{spot.top}px"
    onkeydown={keys}
  >
    <a role="menuitem" href={detailsHref} onclick={() => hide()}><Icon name="explore" />{m.for_you_card_details()}</a>
    <button role="menuitem" type="button" onclick={() => act(onFinish)}><Icon name="check" />{m.for_you_card_finished()}</button>
    <button role="menuitem" type="button" onclick={() => act(onRemove)}><Icon name="close" />{m.for_you_card_remove()}</button>
  </div>
{/if}
