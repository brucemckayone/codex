<script lang="ts">
  import { melt } from '@melt-ui/svelte';
  import { flip } from 'svelte/animate';
  import { fade } from 'svelte/transition';
  import { toaster } from './toast-store';

  const { toasts, elements: { content, title, description, close } } = toaster;

  /* The toasts sit at the root, outside an org's brand scope. Inside an org
     (the frame's `data-frame="inside"`) they take the frame's type and ink,
     as H's speaks in the page's own (Codex-4mxee.10.6): read again whenever
     the toasts change, so a toast shown on another org's page reads that
     one's. */
  const fromFrame = (count: number) => (box: HTMLElement) => {
    if (count === 0) return;
    const frame = document.querySelector<HTMLElement>('[data-frame="inside"]');
    if (!frame) return;
    const look = getComputedStyle(frame);
    box.style.setProperty('--_toast-font', look.fontFamily);
    box.style.setProperty('--_toast-ink', look.getPropertyValue('--color-text').trim());
    box.style.setProperty('--_toast-ground', look.getPropertyValue('--color-background').trim());
  };
</script>

<div class="toaster" {@attach fromFrame($toasts.length)}>
  {#each $toasts as t (t.id)}
    <div
      use:melt={$content(t.id)}
      class="toast"
      data-variant={t.data.variant}
      transition:fade={{ duration: 200 }}
      animate:flip={{ duration: 300 }}
    >
      <div class="toast-content">
        {#if t.data.title}
          <div use:melt={$title(t.id)} class="toast-title">{t.data.title}</div>
        {/if}
        {#if t.data.description}
          <div use:melt={$description(t.id)} class="toast-description">{t.data.description}</div>
        {/if}
        {#if t.data.action && 'href' in t.data.action}
          <a
            class="toast-action"
            href={t.data.action.href}
            target={t.data.action.newTab ? '_blank' : undefined}
            rel={t.data.action.newTab ? 'noopener noreferrer' : undefined}
            onclick={() => toaster.remove(t.id)}
          >
            {t.data.action.label}
          </a>
        {:else if t.data.action && 'onPress' in t.data.action}
          {@const press = t.data.action}
          <button
            type="button"
            class="toast-action"
            onclick={() => {
              toaster.remove(t.id);
              press.onPress();
            }}
          >
            {press.label}
          </button>
        {/if}
      </div>
      <button use:melt={$close(t.id)} class="toast-close" aria-label="Close">
        ✕
      </button>
    </div>
  {/each}
</div>

<style>
  .toaster {
    position: fixed;
    bottom: var(--space-4);
    /* While a dialog holds the page, WebKit drops the scrollbar's gutter
       and the viewport widens by it; the lock publishes that width
       (lib/utils/scroll-lock.ts), so the toasts stay where they were. */
    right: calc(var(--space-4) + var(--scroll-lock-pad, 0px));
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    z-index: var(--z-toast);
    pointer-events: none;
  }

  .toast {
    display: flex;
    align-items: start;
    justify-content: space-between;
    gap: var(--space-4);
    min-width: 300px;
    max-width: 400px;
    padding: var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    border: var(--border-width) var(--border-style) var(--color-border);
    box-shadow: var(--shadow-lg);
    pointer-events: auto;
  }

  .toast-content {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    flex: 1;
  }

  .toast-title {
    font-weight: var(--font-semibold);
    font-size: var(--text-sm);
    color: var(--color-text);
  }

  .toast-description {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .toast-close {
    background: transparent;
    border: none;
    color: var(--color-text-muted);
    cursor: pointer;
    font-size: var(--text-sm);
    padding: 0;
  }

  .toast-close:hover {
    color: var(--color-text);
  }

  .toast-action {
    align-self: flex-start;
    padding: 0;
    border: none;
    background: none;
    font-family: inherit;
    cursor: pointer;
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    color: var(--color-link);
    text-decoration: underline;
    text-underline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }

  .toast-action:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* Inside an org, for someone inside (the frame's `data-frame="inside"`;
     never the studio): prototype H's one toast (kit/app.css `.ap-toast`,
     cont.css `.ap-toast__undo`; Codex-4mxee.10.6). One line, centred above
     the dock, in the page's ground on its ink; its action an outlined pill.
     Centred between two edges, so the right edge (and its scroll-lock pad)
     stays the one above. */
  /* Where H's sits, measured beside it (pairs-e10d): just above the
     phone's dock (H 90 px up), just above the desktop's bar (H 77 px up, 11
     above the bar's top). */
  :global(html:has([data-frame='inside'])) .toaster {
    left: var(--space-4);
    bottom: calc(var(--space-16) + var(--space-6) + env(safe-area-inset-bottom, 0px));
    align-items: center;
  }

  @media (--breakpoint-lg) {
    :global(html:has([data-frame='inside'])) .toaster {
      bottom: calc(var(--space-16) + var(--space-3) + env(safe-area-inset-bottom, 0px));
    }
  }

  :global(html:has([data-frame='inside'])) .toast {
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
    max-width: min(30rem, 100%);
    padding: var(--space-3) var(--space-4);
    border: none;
    border-radius: var(--radius-lg);
    background: var(--_toast-ink, var(--color-text));
    color: var(--_toast-ground, var(--color-background));
    font-family: var(--_toast-font, inherit);
    text-wrap: pretty;
  }

  /* H's words run on and its Undo follows them in the line, not under. */
  :global(html:has([data-frame='inside'])) .toast-content {
    display: block;
  }

  :global(html:has([data-frame='inside'])) .toast-title {
    display: inline;
  }

  :global(html:has([data-frame='inside'])) :is(.toast-title, .toast-description, .toast-close) {
    color: inherit;
  }

  :global(html:has([data-frame='inside'])) .toast-title {
    font-weight: var(--font-normal);
  }

  :global(html:has([data-frame='inside'])) .toast-action {
    display: inline-block;
    margin-inline-start: var(--space-2);
    padding: var(--space-1) var(--space-3);
    border: var(--border-width) var(--border-style) currentColor;
    border-radius: var(--radius-full);
    color: inherit;
    text-decoration: none;
  }

  /* Variants */
  .toast[data-variant="success"] {
    border-left: var(--border-width-toast) var(--border-style) var(--color-success);
  }
  .toast[data-variant="error"] {
    border-left: var(--border-width-toast) var(--border-style) var(--color-error);
  }
  .toast[data-variant="warning"] {
    border-left: var(--border-width-toast) var(--border-style) var(--color-warning);
  }
</style>
