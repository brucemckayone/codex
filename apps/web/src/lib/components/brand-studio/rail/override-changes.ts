/**
 * What changed inside `tokenOverrides`, said in the words of the control that
 * changed it.
 *
 * That map holds two kinds of thing. Most of its keys are fine-tunes, a colour
 * or a shadow, and "Fine-tune & hero overrides" says enough. A few are whole
 * choices that happen to be stored there: how every page looks, the card
 * style, what the org mainly makes. The change ledger is the last thing read
 * before a save, so each of those is named, with what it was changed to, and
 * is reset on its own.
 *
 * A new choice kept in the map is named here, in {@link CHOICES}. One that is
 * not falls in with the fine-tunes.
 */
import {
  CARD_DIAL_KEY_PREFIX,
  CARD_STYLE_KEY,
  DEFAULT_LOOK,
  FOCUS_KEY,
  LEAD_KEY,
  LOOK_KEY,
  LOOKS,
} from '@codex/validation/pure';
import { CARD_STYLE_REGISTRY } from '$lib/card-styles/registry';
import { resolveCardStyle } from '$lib/card-styles/resolve';
import { LOOK_WORDS } from '$lib/components/brand-editor/levels/look-words';
import { FOCUS_CHOICES, LEAD_CHOICES } from '$lib/front/front-editor';
import { focusAndLead } from '$lib/front/front-model';

type Overrides = Readonly<Record<string, string | null>>;

/** One line of the ledger, and the keys its Reset puts back. */
export interface OverrideChange {
  readonly id: string;
  readonly label: string;
  readonly keys: readonly string[];
}

interface NamedChoice {
  readonly id: string;
  /** Whether this choice is what wrote the key. */
  readonly owns: (key: string) => boolean;
  /** Its name and what it is now, read from the draft. */
  readonly says: (now: Overrides) => string;
}

const labelIn = <V extends string>(
  choices: readonly { readonly value: V; readonly label: string }[],
  value: V
): string => choices.find((c) => c.value === value)?.label ?? value;

const CHOICES: readonly NamedChoice[] = [
  {
    id: 'look',
    owns: (key) => key === LOOK_KEY,
    // Only a space that may choose one can have changed it, so the value is
    // named as it stands; which look a page wears is `$lib/look/look`'s.
    says: (now) => {
      const look = LOOKS.find((l) => l === now[LOOK_KEY]) ?? DEFAULT_LOOK;
      return `How your pages look: ${LOOK_WORDS[look].label}`;
    },
  },
  {
    id: 'card-style',
    owns: (key) => key === CARD_STYLE_KEY,
    says: (now) =>
      `Card style: ${CARD_STYLE_REGISTRY[resolveCardStyle(now)].name}`,
  },
  {
    id: 'card-dials',
    owns: (key) => key.startsWith(CARD_DIAL_KEY_PREFIX),
    says: () => 'Card style adjustments',
  },
  {
    id: 'focus',
    owns: (key) => key === FOCUS_KEY,
    says: (now) =>
      `What you mainly make: ${labelIn(FOCUS_CHOICES, focusAndLead(now).focus)}`,
  },
  {
    id: 'lead',
    owns: (key) => key === LEAD_KEY,
    says: (now) =>
      `Your selling page opens with: ${labelIn(LEAD_CHOICES, focusAndLead(now).lead)}`,
  },
];

/** The keys the two maps disagree on. A key set to null is not a key left out. */
function changedKeys(saved: Overrides, pending: Overrides): string[] {
  return [...new Set([...Object.keys(saved), ...Object.keys(pending)])].filter(
    (key) => key in saved !== key in pending || saved[key] !== pending[key]
  );
}

/** Each choice changed, by name, then every other key as one line called `rest`. */
export function overrideChanges(
  saved: Overrides,
  pending: Overrides,
  rest: string
): OverrideChange[] {
  let keys = changedKeys(saved, pending);
  const changes: OverrideChange[] = [];
  for (const choice of CHOICES) {
    const own = keys.filter(choice.owns);
    if (own.length === 0) continue;
    changes.push({ id: choice.id, label: choice.says(pending), keys: own });
    keys = keys.filter((key) => !own.includes(key));
  }
  if (keys.length > 0) changes.push({ id: 'fine-tunes', label: rest, keys });
  return changes;
}
