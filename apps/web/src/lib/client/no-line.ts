/**
 * With no line, the page stays (Codex-bcc8q). SvelteKit gives a link that
 * cannot be fetched to the browser, whose own "you are offline" page takes the
 * place of ours, and whatever was playing stops. Our Kit patch keeps the page
 * and says which address did not open; this says it to the person, once, with
 * a way to ask again.
 *
 * A link that leaves the app (the studio, the account, somebody else's site)
 * never reaches that patch: with no line it is held back here.
 *
 * Call it once, as the root layout is made.
 */
import { onMount } from 'svelte';
import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
import { toast } from '$lib/components/ui/Toast';
import * as m from '$paraglide/messages';

/** What our Kit patch dispatches on the window: the address that did not open. */
export const NO_LINE = 'codex:no-line';

export function staysWithNoLine(): void {
  let said: string | null = null;

  const unsay = () => {
    if (said) toast.dismiss(said);
    said = null;
  };

  function say(href: string): void {
    unsay();
    said = toast.add({
      title: m.no_line_stayed(),
      variant: 'warning',
      action: { label: m.common_try_again(), onPress: () => again(href) },
    }).id;
  }

  function again(href: string): void {
    if (new URL(href).origin === location.origin) void goto(href);
    else if (navigator.onLine) location.assign(href);
    else say(href);
  }

  beforeNavigate(({ type, to, willUnload, cancel }) => {
    if (type !== 'link' || !willUnload || !to || navigator.onLine) return;
    // A mail or a telephone link needs no line.
    if (!to.url.protocol.startsWith('http')) return;
    cancel();
    say(to.url.href);
  });
  afterNavigate(unsay);

  onMount(() => {
    const told = (event: Event) =>
      say((event as CustomEvent<{ href: string }>).detail.href);
    window.addEventListener(NO_LINE, told);
    return () => window.removeEventListener(NO_LINE, told);
  });
}
