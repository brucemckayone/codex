/**
 * The sidebar's lists you can close (prototype H, kit/side.js `sec`; Apple:
 * "group hierarchy with disclosure controls"): Your portals and History.
 * Which are closed is remembered in this browser, for the person signed in
 * (`USER_SCOPED_LOCAL_KEYS`), so the next person here starts with both open.
 *
 * Read from localStorage once, after the page wakes (`loadClosedGroups`, in
 * each list's onMount), never while it hydrates: the server draws both
 * open, and a first client render that differed would not match its HTML.
 * So a list remembered closed folds as the page wakes.
 */
import { browser } from '$app/environment';
import { registerUserScopedReset } from '$lib/client/user-scoped-state';

export type SidebarGroup = 'portals' | 'history';

/** localStorage key; also listed in `USER_SCOPED_LOCAL_KEYS`. */
export const SIDEBAR_GROUPS_KEY = 'codex-sidebar-groups';

const GROUPS: readonly SidebarGroup[] = ['portals', 'history'];

/** The closed ones, from what was stored; anything unreadable reads as none. */
export function parseClosedGroups(raw: string | null): Set<SidebarGroup> {
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(GROUPS.filter((group) => parsed.includes(group)));
  } catch {
    return new Set();
  }
}

export function serializeClosedGroups(
  closed: ReadonlySet<SidebarGroup>
): string {
  return JSON.stringify(GROUPS.filter((group) => closed.has(group)));
}

let closed = $state<Set<SidebarGroup>>(new Set());
let read = false;

/** Read what this browser remembers, once; call it from onMount. */
export function loadClosedGroups(): void {
  if (read || !browser) return;
  read = true;
  try {
    closed = parseClosedGroups(localStorage.getItem(SIDEBAR_GROUPS_KEY));
  } catch {
    closed = new Set();
  }
}

/** Whether a list is open (both are, until this browser was told otherwise). */
export function groupOpen(group: SidebarGroup): boolean {
  return !closed.has(group);
}

/** Open or close a list, and remember it in this browser. */
export function setGroupOpen(group: SidebarGroup, open: boolean): void {
  loadClosedGroups();
  const next = new Set(closed);
  if (open) next.delete(group);
  else next.add(group);
  closed = next;
  try {
    localStorage.setItem(SIDEBAR_GROUPS_KEY, serializeClosedGroups(next));
  } catch {
    // Storage refused (a private window): the choice holds for this page.
  }
}

// Another person signs in: both open again (the key itself is cleared too).
registerUserScopedReset(() => {
  closed = new Set();
  read = false;
});
