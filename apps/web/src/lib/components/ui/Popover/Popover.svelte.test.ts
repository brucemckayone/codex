import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { lessMotion } from '$lib/motion/less-motion.svelte';
import {
  createRawSnippet,
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import Popover from './Popover.svelte';
import PopoverArrow from './PopoverArrow.svelte';
import PopoverClose from './PopoverClose.svelte';
import PopoverContent from './PopoverContent.svelte';
import PopoverHarness from './PopoverHarness.test.svelte';
import PopoverTrigger from './PopoverTrigger.svelte';

// The reduced-motion gate PopoverContent reads, set per test. Off by default.
const motion = vi.hoisted(() => ({ reduce: false }));
vi.mock('svelte/motion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('svelte/motion')>()),
  prefersReducedMotion: {
    get current() {
      return motion.reduce;
    },
  },
}));

/**
 * Popover component unit tests.
 *
 * Popover is a compound component built on Melt UI's createPopover. Sub-
 * components (PopoverTrigger/Content/Close/Arrow) require the parent context,
 * so they are tested via PopoverHarness which wires a realistic composition.
 * Interactive focus-trap, outside-click, and positioning behaviour is covered
 * by E2E tests — Melt UI's actions rely on pointer events and floating-ui
 * layout which JSDOM cannot fully exercise.
 */

describe('Popover', () => {
  let component: ReturnType<typeof mount> | null = null;

  afterEach(() => {
    if (component) {
      unmount(component);
      component = null;
    }
    document.body.innerHTML = '';
  });

  test('renders children when closed', () => {
    const children = createRawSnippet(() => ({
      render: () => '<button data-testid="trigger">Open</button>',
    }));

    component = mount(Popover, {
      target: document.body,
      props: { children },
    });

    expect(document.querySelector('[data-testid="trigger"]')).toBeTruthy();
  });

  test('does not render content when closed', () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: false },
    });

    flushSync();

    expect(
      document.querySelector('[data-testid="popover-content"]')
    ).toBeNull();
  });

  test('renders content when open', () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true },
    });

    flushSync();

    const content = document.querySelector('[data-testid="popover-content"]');
    expect(content).toBeTruthy();
    expect(content?.textContent).toContain('Popover body text');
  });

  test('fires onOpenChange when close button is clicked', () => {
    const onOpenChange = vi.fn();
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true, onOpenChange },
    });

    flushSync();

    const closeButton = document.querySelector<HTMLButtonElement>(
      '[data-testid="popover-close"]'
    );
    expect(closeButton).toBeTruthy();
    closeButton?.click();
    flushSync();

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('PopoverTrigger', () => {
  let component: ReturnType<typeof mount> | null = null;

  afterEach(() => {
    if (component) {
      unmount(component);
      component = null;
    }
    document.body.innerHTML = '';
  });

  test('has aria-haspopup="dialog" and aria-expanded reflecting state', () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: false },
    });

    flushSync();

    const trigger = document.querySelector('[data-testid="popover-trigger"]');
    expect(trigger?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger?.getAttribute('aria-expanded')).toBe('false');
  });

  test('aria-expanded becomes "true" when popover is open', () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true },
    });

    flushSync();

    const trigger = document.querySelector('[data-testid="popover-trigger"]');
    expect(trigger?.getAttribute('aria-expanded')).toBe('true');
    expect(trigger?.getAttribute('data-state')).toBe('open');
  });

  // Popover.Root's default. Melt derives its own aria-expanded and
  // data-state from visibility there, which is always on, so a closed
  // popover said "true" and "open".
  test('under forceVisible, a closed popover says aria-expanded="false"', () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: false, forceVisible: true },
    });
    flushSync();
    const trigger = document.querySelector('[data-testid="popover-trigger"]');
    expect(trigger?.getAttribute('aria-expanded')).toBe('false');
    expect(trigger?.getAttribute('data-state')).toBe('closed');
  });

  // Melt's focus trap is on unless the root turns it off, and the panel's
  // semantics follow it.
  test('while it traps Tab, the panel is a modal dialog', () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true },
    });
    flushSync();
    const panel = document.querySelector('[data-testid="popover-content"]');
    expect(panel?.getAttribute('role')).toBe('dialog');
    expect(panel?.getAttribute('aria-modal')).toBe('true');
  });

  test('with disableFocusTrap, it is a non-modal dialog', () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true, disableFocusTrap: true },
    });
    flushSync();
    const panel = document.querySelector('[data-testid="popover-content"]');
    expect(panel?.getAttribute('role')).toBe('dialog');
    expect(panel?.hasAttribute('aria-modal')).toBe(false);
  });

  test('under forceVisible, an open popover says data-state="open"', () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true, forceVisible: true },
    });
    flushSync();
    const trigger = document.querySelector('[data-testid="popover-trigger"]');
    expect(trigger?.getAttribute('data-state')).toBe('open');
  });

  test('aria-controls references the popover content id when open', () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true },
    });

    flushSync();

    const trigger = document.querySelector('[data-testid="popover-trigger"]');
    const controlsId = trigger?.getAttribute('aria-controls');
    expect(controlsId).toBeTruthy();

    const content = document.getElementById(controlsId!);
    expect(content).toBe(
      document.querySelector('[data-testid="popover-content"]')
    );
  });
});

describe('PopoverContent', () => {
  let component: ReturnType<typeof mount> | null = null;

  afterEach(() => {
    if (component) {
      unmount(component);
      component = null;
    }
    document.body.innerHTML = '';
  });

  test('is focusable via tabindex="-1"', () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true },
    });

    flushSync();

    const content = document.querySelector('[data-testid="popover-content"]');
    expect(content?.getAttribute('tabindex')).toBe('-1');
  });

  test('is a dialog, so its aria-label names it', () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true },
    });
    flushSync();
    const content = document.querySelector('[data-testid="popover-content"]');
    expect(content?.getAttribute('role')).toBe('dialog');
  });

  test('has data-state="open" when popover is open', () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true },
    });

    flushSync();

    const content = document.querySelector('[data-testid="popover-content"]');
    expect(content?.getAttribute('data-state')).toBe('open');
  });
});

describe('Popover focus on close', () => {
  let component: ReturnType<typeof mount> | null = null;

  // Without motion, so the panel is gone once it closes. With it, jsdom never
  // ends the fly-out and ignores `inert`, so the leaving panel (still mounted
  // under forceVisible, Root's default) keeps Melt's trap and takes focus
  // back. A browser makes it inert and removes it 150ms later: Escape gives
  // the trigger focus there in Chromium and WebKit alike.
  beforeEach(() => {
    motion.reduce = true;
  });

  afterEach(() => {
    if (component) {
      unmount(component);
      component = null;
    }
    motion.reduce = false;
    document.body.innerHTML = '';
  });

  // Melt sets the panel up a tick after it opens, and moves focus a moment
  // after it closes (a 1ms sleep, then a tick): each is let settle, as a
  // person's open and close are never in the same microtask.
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

  function close() {
    document
      .querySelector<HTMLButtonElement>('[data-testid="popover-close"]')
      ?.click();
    flushSync();
  }

  test('goes back to the trigger by default', async () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true },
    });
    flushSync();
    await settle();
    close();
    await settle();
    expect(document.activeElement).toBe(
      document.querySelector('[data-testid="popover-trigger"]')
    );
  });

  test('Escape closes it', async () => {
    const onOpenChange = vi.fn();
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true, onOpenChange },
    });
    flushSync();
    await settle();
    // From inside the panel, as a key press is: Melt ignores one whose target
    // is not an element.
    document
      .querySelector('[data-testid="popover-content"]')
      ?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
      );
    flushSync();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  // A popover that mounts closed has not closed: focus stays where it is.
  test('mounting closed moves no focus', async () => {
    const field = document.createElement('input');
    document.body.appendChild(field);
    field.focus();
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: false },
    });
    flushSync();
    await settle();
    expect(document.activeElement).toBe(field);
  });

  test('mounting closed never asks closeFocus', async () => {
    const closeFocus = vi.fn(() => null);
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: false, closeFocus },
    });
    flushSync();
    await settle();
    expect(closeFocus).not.toHaveBeenCalled();
  });

  test('goes where closeFocus says', async () => {
    const editor = document.createElement('div');
    editor.tabIndex = -1;
    document.body.appendChild(editor);
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true, closeFocus: () => editor },
    });
    flushSync();
    await settle();
    close();
    await settle();
    expect(document.activeElement).toBe(editor);
  });
});

describe('Popover motion', () => {
  let component: ReturnType<typeof mount> | null = null;

  afterEach(() => {
    if (component) {
      unmount(component);
      component = null;
    }
    motion.reduce = false;
    document.body.innerHTML = '';
  });

  function openThenClose() {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true },
    });
    flushSync();
    document
      .querySelector<HTMLButtonElement>('[data-testid="popover-close"]')
      ?.click();
    flushSync();
    return document.querySelector<HTMLElement>(
      '[data-testid="popover-content"]'
    );
  }

  // The control: with motion, the panel is still flying out (jsdom never
  // ends a transition, and Svelte makes a leaving panel inert).
  test('with motion, the panel flies out', () => {
    const panel = openThenClose();
    expect(panel?.inert).toBe(true);
  });

  // The gate is svelte/motion's, as Dialog.Content's is.
  test('under reduced motion, the panel goes at once', () => {
    motion.reduce = true;
    expect(openThenClose()).toBeNull();
  });

  test('nor does it fly for somebody who asked for less movement here', () => {
    lessMotion.toggle();
    try {
      expect(openThenClose()).toBeNull();
    } finally {
      lessMotion.toggle();
    }
  });
});

describe('PopoverClose', () => {
  let component: ReturnType<typeof mount> | null = null;

  afterEach(() => {
    if (component) {
      unmount(component);
      component = null;
    }
    document.body.innerHTML = '';
  });

  test('renders as a button inside content', () => {
    component = mount(PopoverHarness, {
      target: document.body,
      props: { open: true },
    });

    flushSync();

    const close = document.querySelector('[data-testid="popover-close"]');
    expect(close?.tagName.toLowerCase()).toBe('button');
    expect(close?.textContent).toContain('Close');
  });
});

describe('Popover compound component integration', () => {
  test('all components can be imported together', () => {
    expect(Popover).toBeDefined();
    expect(PopoverTrigger).toBeDefined();
    expect(PopoverContent).toBeDefined();
    expect(PopoverArrow).toBeDefined();
    expect(PopoverClose).toBeDefined();
  });

  test('index exports named components and aliases', async () => {
    const exports = await import('./index.js');
    expect(exports.Popover).toBeDefined();
    expect(exports.PopoverTrigger).toBeDefined();
    expect(exports.PopoverContent).toBeDefined();
    expect(exports.PopoverArrow).toBeDefined();
    expect(exports.PopoverClose).toBeDefined();
    expect(exports.Root).toBeDefined();
    expect(exports.Trigger).toBeDefined();
    expect(exports.Content).toBeDefined();
    expect(exports.Arrow).toBeDefined();
    expect(exports.Close).toBeDefined();
  });
});
