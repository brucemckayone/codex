/**
 * "Your selling page": the studio's editor for the Front (Org Home epic 12,
 * Codex-4mxee.12.3; prototype H `home/kit/settings.js` group 5, with B3's
 * groups 3 and 4, what the org mainly makes and what the page opens with).
 * PURE: the words, the choices, and which choice would break and why.
 *
 * THE PAGE'S OWN RULES. A choice is greyed with its reason when the Front
 * would not draw it: the same bounds the page keeps (`front-model`: no world
 * in Letter, no frame without something to frame, a lead that needs what the
 * org has not got falls back to the idea). What the org has is read from the
 * preview itself (`FrontFacts`, reported by the framed Front), so the editor
 * and the page never disagree.
 *
 * SMALL STORED VALUES. A writer never stores a default: a layout equal to its
 * look's own, the plain button, an empty field and a switch left on are each
 * absent, so a later change to a look's defaults reaches every org that kept
 * them (H writes only what differs, `fl`).
 */
import {
  FOCUS_KEY,
  type Focus,
  FRONT_LAYOUTS,
  FRONT_LOOK_DEFAULTS,
  type FrontCta,
  type FrontLayoutKey,
  type FrontLook,
  type FrontSettings,
  type FrontSwitch,
  frontSettingsSchema,
  LEAD_FOR,
  LEAD_KEY,
  type Lead,
  readFront,
  type StoredFront,
} from '@codex/validation';
import type { OrganizationData } from '$lib/types';
import {
  flagshipOf,
  frames,
  leadPiece,
  lookOf,
  type MediaKind,
  TOP_BACK,
} from './front-model';
import type { FrontInput } from './front-view';

/** What the org has, as the Front would draw it (reported by the preview). */
export interface FrontFacts {
  /** A film that can play. */
  film: boolean;
  /** The film has a first frame of its own. */
  filmFrame: boolean;
  /** The org's own picture (the Front's upload). */
  picture: boolean;
  /** Each lead's own picture: the free piece's, the main portal's, the person's. */
  pictures: Record<'work' | 'portal' | 'person', boolean>;
  free: boolean;
  portal: boolean;
  /** Three subjects with pictures. */
  subjects: boolean;
  person: boolean;
  /** Two people or more make the work: one person's Who is their letter, whatever is chosen. */
  several: boolean;
}

/**
 * What the framed Front has, from the same input it draws from, for the
 * editor's greyed choices: a lead's own picture is the one `mediaOf` takes
 * (the newest free piece's, the main portal's, the first person's).
 */
export function frontFacts(
  i: Pick<
    FrontInput,
    | 'settings'
    | 'pieces'
    | 'portals'
    | 'picture'
    | 'film'
    | 'leadTopics'
    | 'leadPeople'
  >
): FrontFacts {
  const piece = leadPiece(i.pieces, i.settings.focus);
  const flagship = flagshipOf(i.portals);
  const person = i.leadPeople?.[0] ?? null;
  return {
    film: i.film !== null,
    filmFrame: i.film?.poster != null,
    picture: i.picture !== null,
    pictures: {
      work: piece?.image != null,
      portal: flagship?.image != null,
      person: person?.image != null,
    },
    free: piece !== null,
    portal: i.portals.length > 0,
    subjects: (i.leadTopics ?? []).filter((t) => t.image).length >= 3,
    person: person !== null,
    several: (i.leadPeople?.length ?? 0) > 1,
  };
}

export interface Choice<V extends string = string> {
  value: V;
  label: string;
  says?: string;
  /** Why it cannot be picked now; absent when it can. */
  na?: string;
}

/**
 * The org's own part of the stored value, the part the brand save writes:
 * never the picture or the poster, which only their uploads write.
 */
export function ownFront(stored: StoredFront): FrontSettings {
  const source: Record<string, unknown> = stored;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(frontSettingsSchema.shape)) {
    if (source[key] !== undefined) out[key] = source[key];
  }
  return out as FrontSettings;
}

/**
 * The brand save's `front`: absent when the draft holds none (one kept
 * before the field existed), null when nothing is set, else the JSON.
 */
export function frontToSave(
  front: FrontSettings | undefined
): string | null | undefined {
  if (front === undefined) return undefined;
  return Object.keys(front).length > 0 ? JSON.stringify(front) : null;
}

/** The editor's unsaved brand, as much of it as the Front reads. */
export interface PendingBrand {
  front?: FrontSettings;
  tokenOverrides: Record<string, string | null>;
  primaryColor: string;
  secondaryColor: string | null;
  accentColor: string | null;
  backgroundColor: string | null;
}

/**
 * The org as the studio's preview draws it: the editor's unsaved settings,
 * overrides and colours over the saved org, keeping the saved picture and
 * poster (only their uploads change them). With no editor open, the org.
 */
export function withPending<
  O extends Pick<OrganizationData, 'front' | 'brandColors' | 'brandFineTune'>,
>(org: O, pending: PendingBrand | null): O {
  if (!pending) return org;
  const { picture, poster } = readFront(org.front);
  return {
    ...org,
    front: JSON.stringify({
      ...(pending.front ?? ownFront(readFront(org.front))),
      ...(picture ? { picture } : {}),
      ...(poster ? { poster } : {}),
    }),
    brandColors: {
      primary: pending.primaryColor,
      secondary: pending.secondaryColor,
      accent: pending.accentColor,
      background: pending.backgroundColor,
    },
    brandFineTune: {
      ...org.brandFineTune,
      tokenOverrides: JSON.stringify(pending.tokenOverrides),
    },
  };
}

/** The picture's kinds: raster only, as the worker refuses an SVG before storing anything. */
export const FRONT_PICTURE_TYPES: readonly string[] = [
  'image/png',
  'image/jpeg',
  'image/webp',
];

// ── The words (H's) ──────────────────────────────────────────────────────

export const LOOK_CHOICES: readonly Choice<FrontLook>[] = [
  {
    value: 'world',
    label: 'World: your own world, as a portal has',
    says: 'Your own world (your shader) behind the first screen and the close. One button follows you down the page, as on a portal.',
  },
  {
    value: 'stage',
    label: 'Stage: your work leads',
    says: 'Your picture or film fills the first screen, and the next row peeks in under it.',
  },
  {
    value: 'letter',
    label: 'Letter: your words lead',
    says: 'Your words, large, on your own ground, with the picture framed beside them. Needs no shader, film or picture.',
  },
];

type LayoutLabels = {
  [K in FrontLayoutKey]: Record<(typeof FRONT_LAYOUTS)[K][number], string>;
};
export const LAYOUT_LABELS: LayoutLabels = {
  top: {
    centre: 'Centred',
    low: 'Low on the left',
    side: 'Beside a framed picture',
  },
  media: {
    world: 'Your world (your shader)',
    picture: 'A picture',
    film: 'Your film',
    none: 'Nothing: your words alone',
  },
  taste: {
    row: 'A row of cards',
    lead: 'One large, two small',
    list: 'A list, with previews',
  },
  inside: {
    doors: 'A picture for each subject',
    index: 'An index of subjects',
  },
  portal: {
    window: 'A window onto its world',
    billboard: 'Its cover, the full width',
    plate: 'Its cover beside the words',
  },
  who: {
    faces: 'A row of the people',
    letter: 'A note from you, then the others',
  },
  proof: { one: 'One quote, large', three: 'Three quotes' },
  offer: { steps: 'Three side by side', table: 'One list, with prices' },
  close: { ground: 'On the same ground as the top', plain: 'Plain' },
};

export const MEDIA_SAYS: Record<MediaKind, string> = {
  world:
    'Your shader. Still at first, moving once the page has loaded; still for anyone who has asked for less motion.',
  picture:
    'One of your pictures. With a lead of a piece, a portal or a person, it is their own picture.',
  film: 'Your film’s first frame, with Watch our film beside your button.',
  none: 'Nothing behind them: your words on your ground.',
};

export const CTA_CHOICES: readonly Choice<FrontCta>[] = [
  { value: 'join', label: 'Join free' },
  { value: 'start', label: 'Start free (names what you make)' },
  { value: 'own', label: 'Your own words' },
];

export type BlockKey =
  | 'top'
  | 'taste'
  | 'portal'
  | 'inside'
  | 'who'
  | 'proof'
  | 'offer'
  | 'close';
type Rule = 'always' | 'when' | 'choice';

/** The eight blocks in their set order, each with its job and its rule (H `BLOCKS`). */
export const BLOCKS: readonly { key: BlockKey; job: string; rule: Rule }[] = [
  { key: 'top', job: 'Say what this is', rule: 'always' },
  { key: 'taste', job: 'Give a taste', rule: 'when' },
  { key: 'portal', job: 'Show the thing you sell', rule: 'when' },
  { key: 'inside', job: 'Show the depth', rule: 'always' },
  { key: 'who', job: 'Show who', rule: 'choice' },
  { key: 'proof', job: 'Prove it', rule: 'choice' },
  { key: 'offer', job: 'Show the way in, and make the offer', rule: 'always' },
  { key: 'close', job: 'Make the offer, once more', rule: 'always' },
];

export const RULE_WORD: Record<Rule, string> = {
  always: 'always there',
  when: 'when you have one',
  choice: 'your choice',
};

const WHEN_NEEDS: Partial<Record<BlockKey, string>> = {
  taste: 'Shows when you have a free piece.',
  portal: 'Shows when you have a portal.',
};

export const FOCUS_CHOICES: readonly Choice<Focus>[] = [
  {
    value: 'mixed',
    label: 'A mix of everything',
    says: 'The Home opens with Continue. Each kind of work keeps its own row.',
  },
  {
    value: 'watch',
    label: 'Mostly videos',
    says: 'The Home opens with Continue watching. Rows are wide, like a film.',
  },
  {
    value: 'listen',
    label: 'Mostly recordings',
    says: 'The Home opens with the player and what plays next. Covers are square.',
  },
  {
    value: 'read',
    label: 'Mostly articles',
    says: 'The Home opens with the essay you were reading and how long is left.',
  },
  {
    value: 'portals',
    label: 'Mostly portals',
    says: 'The Home opens with your place in the portal and the next practice.',
  },
];

export const LEAD_CHOICES: readonly Choice<Lead>[] = [
  {
    value: 'idea',
    label: 'The idea',
    says: 'Your headline and line, over a still or your film.',
  },
  {
    value: 'work',
    label: 'A piece of work',
    says: 'One free piece, with a preview anyone can play.',
  },
  {
    value: 'portal',
    label: 'The main portal',
    says: 'Your main portal, its stages and its price.',
  },
  {
    value: 'subjects',
    label: 'The subjects',
    says: 'Three doorways, one for each of your subjects.',
  },
  {
    value: 'person',
    label: 'The person',
    says: 'You, and a few words in your own voice.',
  },
];

const labelOf = <V extends string>(list: readonly Choice<V>[], v: V): string =>
  list.find((c) => c.value === v)?.label ?? v;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

// ── What would break ─────────────────────────────────────────────────────

/** The two leads that need something the org has (H `NEEDS`). */
export function leadNa(facts: FrontFacts): Partial<Record<Lead, string>> {
  const out: Partial<Record<Lead, string>> = {};
  if (!facts.free) out.work = 'Needs a free piece. You have none yet.';
  if (!facts.portal) out.portal = 'Needs a portal. You have none yet.';
  return out;
}

const READY: Record<Lead, (f: FrontFacts) => boolean> = {
  idea: () => true,
  work: (f) => f.free,
  portal: (f) => f.portal,
  subjects: (f) => f.subjects,
  person: (f) => f.person,
};

/** What the page opens with: the lead when the org has what it needs, else the idea (`leadOf`). */
export const shownLead = (lead: Lead, facts: FrontFacts): Lead =>
  READY[lead](facts) ? lead : 'idea';

/** What a pair of focus and lead means, including the ones that make little sense (H `pairNote`). */
export function pairNote(focus: Focus, lead: Lead, facts: FrontFacts): string {
  const l = lower(labelOf(LEAD_CHOICES, lead));
  if (!READY[lead](facts)) {
    return `${labelOf(LEAD_CHOICES, lead)} needs something you have not got, so the page opens with ${lower(labelOf(LEAD_CHOICES, 'idea'))} instead.`;
  }
  if (lead === LEAD_FOR[focus]) {
    return 'The usual pairing: the page opens with what the Home is built around.';
  }
  const f = lower(labelOf(FOCUS_CHOICES, focus));
  return `Visitors see the selling page and members see the Home, so they can differ. Yours opens with ${l} and the Home is built for ${f}. Nothing is hidden.`;
}

/** A picture stands behind the words: the lead's own, else the org's (`mediaOf`). */
const hasPicture = (lead: Lead, f: FrontFacts): boolean =>
  f.picture ||
  (lead === 'work' || lead === 'portal' || lead === 'person'
    ? f.pictures[lead]
    : false);
/** A film shows its first frame, or the org's picture (`mediaOf`). */
const hasFilm = (f: FrontFacts): boolean =>
  f.film && (f.filmFrame || f.picture);

/** Behind the words: each choice that would break, with why (H `dis`). */
export function mediaNa(
  look: FrontLook,
  lead: Lead,
  facts: FrontFacts
): Partial<Record<MediaKind, string>> {
  const shown = shownLead(lead, facts);
  const out: Partial<Record<MediaKind, string>> = {};
  if (look === 'letter') {
    out.world = 'Not in Letter: its words stand on your own ground.';
  }
  if (!hasPicture(shown, facts)) {
    out.picture = 'Needs a picture. You have none yet.';
  }
  if (!facts.film) out.film = 'Needs a film. You have none yet.';
  else if (!hasFilm(facts)) {
    out.film = 'Needs your film’s first frame, or a picture of your own.';
  }
  return out;
}

type Settings = Pick<FrontSettings, 'look' | 'layouts' | 'off'>;

function layout<K extends FrontLayoutKey>(
  s: Settings,
  key: K
): (typeof FRONT_LAYOUTS)[K][number] {
  const picked = s.layouts?.[key];
  return (picked ??
    FRONT_LOOK_DEFAULTS[lookOf(s)][key]) as (typeof FRONT_LAYOUTS)[K][number];
}

/** What the page draws behind the words (`mediaOf`, read from the facts). */
export function shownMedia(
  s: Settings,
  lead: Lead,
  facts: FrontFacts
): MediaKind {
  const look = lookOf(s);
  const asked = layout(s, 'media');
  const want = look === 'letter' && asked === 'world' ? 'picture' : asked;
  const shown = shownLead(lead, facts);
  if (want === 'film' && hasFilm(facts)) return 'film';
  if ((want === 'picture' || want === 'film') && hasPicture(shown, facts)) {
    return 'picture';
  }
  if (want === 'none' || look === 'letter') return 'none';
  return 'world';
}

/** Where the first screen's words sit (`topPlan`): beside needs something to frame. */
export function shownTop(
  s: Settings,
  lead: Lead,
  facts: FrontFacts
): 'centre' | 'low' | 'side' {
  const asked = layout(s, 'top');
  return asked === 'side' && !frames(shownMedia(s, lead, facts))
    ? TOP_BACK[lookOf(s)]
    : asked;
}

export interface BlockRow {
  key: BlockKey;
  job: string;
  rule: string;
  /** The org has switched it off. */
  off: boolean;
  /** The org may switch it off. */
  switchable: boolean;
  /** What is picked, in words ("Not shown" when off). */
  picked: string;
  /** The layout the page draws. */
  now: string;
  /** The block's layouts (none for the close's partner words), each with why it cannot be picked. */
  choices: Choice[];
  /** When the block shows only with something the org has. */
  needs?: string;
}

/** Each block, one line: its job, its rule, what is picked, its choices (H `rows`). */
export function blockRows(
  s: Settings,
  lead: Lead,
  facts: FrontFacts
): BlockRow[] {
  return BLOCKS.map(({ key, job, rule }) => {
    const off = (s.off ?? []).includes(key as FrontSwitch);
    const labels = LAYOUT_LABELS[key] as Record<string, string>;
    // With one person, the page draws Who as their letter whatever is
    // chosen (`whoOf`), so the row says so and offers neither layout.
    const onePerson = key === 'who' && !facts.several;
    const now =
      key === 'top'
        ? shownTop(s, lead, facts)
        : onePerson
          ? 'letter'
          : layout(s, key);
    const sideNa =
      key === 'top' && !frames(shownMedia(s, lead, facts))
        ? 'Beside a framed picture needs a picture or your film behind your words.'
        : undefined;
    const na = (value: string): string | undefined =>
      onePerson
        ? 'With one person making the work, your page shows them in their own words.'
        : value === 'side'
          ? sideNa
          : undefined;
    const choices: Choice[] = (FRONT_LAYOUTS[key] as readonly string[]).map(
      (value) => {
        const why = na(value);
        return {
          value,
          label: labels[value] ?? value,
          ...(why ? { na: why } : {}),
        };
      }
    );
    return {
      key,
      job,
      rule: RULE_WORD[rule],
      off,
      switchable: rule === 'choice',
      picked: off ? 'Not shown' : (labels[now] ?? now),
      now,
      choices,
      ...(WHEN_NEEDS[key] ? { needs: WHEN_NEEDS[key] } : {}),
    };
  });
}

// ── The writers ──────────────────────────────────────────────────────────

/** Drop the keys whose value is empty, so nothing default is stored. */
function tidy(s: FrontSettings): FrontSettings {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s)) {
    if (v === undefined) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
      if (Object.keys(v).length === 0) continue;
    }
    out[k] = v;
  }
  return out as FrontSettings;
}

/** A new look starts from its own layouts (H: `s.fl = {}`). */
export const withLook = (s: FrontSettings, look: FrontLook): FrontSettings =>
  tidy({ ...s, look, layouts: undefined });

/** A block's layout; the look's own is not written, nor one the block has not got. */
export function withLayout(
  s: FrontSettings,
  key: FrontLayoutKey,
  value: string
): FrontSettings {
  if (!(FRONT_LAYOUTS[key] as readonly string[]).includes(value)) return s;
  const layouts: Record<string, string> = { ...s.layouts };
  if (FRONT_LOOK_DEFAULTS[lookOf(s)][key] === value) delete layouts[key];
  else layouts[key] = value;
  return tidy({ ...s, layouts: layouts as FrontSettings['layouts'] });
}

/** Show or hide one of the org's two switchable blocks. */
export function withShown(
  s: FrontSettings,
  key: FrontSwitch,
  shown: boolean
): FrontSettings {
  const rest = (s.off ?? []).filter((k) => k !== key);
  return tidy({ ...s, off: shown ? rest : [...rest, key] });
}

type WordField = 'say' | 'line' | 'ctaWords' | 'pictureAlt';

/** One of the org's words; empty is not written, so the page's own words show. */
export function withWords(
  s: FrontSettings,
  field: WordField,
  value: string
): FrontSettings {
  return tidy({ ...s, [field]: value.trim() === '' ? undefined : value });
}

/** The button; "Join free" is the page's own and is not written. */
export const withCta = (s: FrontSettings, cta: FrontCta): FrontSettings =>
  tidy({ ...s, cta: cta === 'join' ? undefined : cta });

type Quote = NonNullable<FrontSettings['quotes']>[number];

/** Put a quote at `i` (at the end to add one), or take it away with null. */
export function withQuote(
  s: FrontSettings,
  i: number,
  quote: Quote | null
): FrontSettings {
  const quotes = [...(s.quotes ?? [])];
  if (quote === null) quotes.splice(i, 1);
  else quotes[i] = quote;
  return tidy({ ...s, quotes });
}

type Overrides = Record<string, string | null>;

/** What the org mainly makes. The lead goes back to the one it suggests (H). */
export function withFocus(overrides: Overrides, focus: Focus): Overrides {
  const next = { ...overrides };
  delete next[LEAD_KEY];
  if (focus === 'mixed') delete next[FOCUS_KEY];
  else next[FOCUS_KEY] = focus;
  return next;
}

/** What the page opens with; the one the focus suggests is not written. */
export function withLead(
  overrides: Overrides,
  focus: Focus,
  lead: Lead
): Overrides {
  const next = { ...overrides };
  if (lead === LEAD_FOR[focus]) delete next[LEAD_KEY];
  else next[LEAD_KEY] = lead;
  return next;
}

// ── The preview ──────────────────────────────────────────────────────────

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * The block below the first screen whose layout, switch or quotes just
 * changed, for the preview to open at; null when the change is on the first
 * screen (its words, its look, what stands behind) and the top shows it.
 */
export function changedBlock(
  before: FrontSettings,
  after: FrontSettings
): BlockKey | null {
  for (const { key } of BLOCKS) {
    if (key === 'top') continue;
    const changed =
      !same(
        before.layouts?.[key as FrontLayoutKey],
        after.layouts?.[key as FrontLayoutKey]
      ) ||
      (before.off ?? []).includes(key as FrontSwitch) !==
        (after.off ?? []).includes(key as FrontSwitch) ||
      (key === 'proof' && !same(before.quotes, after.quotes)) ||
      (key === 'who' && !same(before.note, after.note));
    if (changed) return key;
  }
  return null;
}
