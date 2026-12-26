/**
 * Finding by words in all this browser holds of the space, with what the
 * server finds beside it. Pure.
 *
 * Every word typed must begin a word somewhere, in any order, with case and
 * accents aside: "smoke copal" finds Copal and Smoke, "lineage" Líneage. The
 * server looks for the words as they were typed, side by side, but in every
 * description, which this browser does not hold: so each finds what the other
 * cannot, and nothing is shown twice.
 */
import type { OrgCatalogue } from '$lib/org-copy/sets';
import {
  pieceHit,
  portalHit,
  type SearchHit,
  type SearchKind,
} from '$lib/search/screen';
import { wordsIn } from '../filter/find';
import { isQuiet } from '../quiet';

// ── What is held ──────────────────────────────────────────────────────

/** Everything here, as search says it: the newest pieces first, then the portals. */
export function heldHits(catalogue: OrgCatalogue | undefined): SearchHit[] {
  if (!catalogue) return [];
  const pieces = Object.values(catalogue.kinds ?? {})
    .flatMap((read) => (read.ok ? read.pieces : []))
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
  const portals = catalogue.portals?.ok ? catalogue.portals.value : [];
  return [
    ...pieces.map((piece) => pieceHit(piece, null)),
    ...portals.map((portal) => ({
      ...portalHit(portal),
      topics: [...(portal.categorySlugs ?? [])],
    })),
  ];
}

/** Both, each once. The server's says more (a description); what is held knows a portal's topics. */
function together(
  held: readonly SearchHit[],
  server: readonly SearchHit[]
): SearchHit[] {
  const all = new Map(held.map((hit) => [hit.key, hit]));
  for (const hit of server) {
    const own = all.get(hit.key);
    all.set(hit.key, own ? { ...own, ...hit, topics: own.topics } : hit);
  }
  return [...all.values()];
}

// ── How well a thing holds the words ──────────────────────────────────

/** What people call a kind: typed, it finds all of them. */
const KIND_WORDS: Record<SearchKind, string[]> = {
  video: ['film', 'films', 'video', 'videos', 'watch'],
  audio: ['recording', 'recordings', 'audio', 'listen'],
  written: ['read', 'reads', 'reading', 'article', 'articles'],
  portal: ['portal', 'portals'],
};

/** Every word a topic goes by: its few large ones and its name. */
export type TopicWords = (slug: string) => string;
/** What a portal holds, by name: its stages, then its practices. Nothing for a piece. */
export type Holds = (hit: SearchHit) => readonly string[];
const HOLDS_NOTHING: Holds = () => [];

type Weighed = readonly [weight: number, words: readonly string[]][];

function weighed(
  hit: SearchHit,
  topicWords: TopicWords,
  holds: Holds
): Weighed {
  return [
    [6, wordsIn(hit.title)],
    [
      3,
      [
        ...hit.topics.flatMap((slug) => wordsIn(topicWords(slug))),
        ...wordsIn(hit.maker?.name ?? ''),
        ...KIND_WORDS[hit.kind],
      ],
    ],
    [2, wordsIn(hit.portal?.kicker ?? '')],
    [2, holds(hit).flatMap(wordsIn)],
    [1, wordsIn(hit.description ?? '')],
  ];
}

const begins = (words: readonly string[], token: string) =>
  words.some((word) => word.startsWith(token));

/** The title counts most, then the topic, the maker and the kind, then what is said of it. 0: it does not hold them all. */
function scoreOf(
  hit: SearchHit,
  tokens: readonly string[],
  topicWords: TopicWords,
  holds: Holds
): number {
  const words = weighed(hit, topicWords, holds);
  let total = 0;
  for (const token of tokens) {
    const held = words.find(([, list]) => begins(list, token));
    if (!held) return 0;
    total += held[0];
  }
  const title = wordsIn(hit.title).join(' ');
  const phrase = tokens.join(' ');
  if (title.startsWith(phrase)) total += 4;
  else if (title.includes(phrase)) total += 2;
  // A stranger's face is first only where its own name was typed.
  const named = tokens.some((token) => begins(wordsIn(hit.title), token));
  const quiet = hit.piece && isQuiet(hit.piece) && !named ? 1 : 0;
  return total + 1 / (1 + title.length / 40) - quiet;
}

// ── A slip of the pen ─────────────────────────────────────────────────

/** How many letters to change to get from one to the other; two that changed places count once. */
function lettersApart(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) =>
      i === 0 ? j : j === 0 ? i : 0
    )
  );
  const at = (i: number, j: number) => rows[i]?.[j] ?? 0;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      let least = Math.min(
        at(i - 1, j) + 1,
        at(i, j - 1) + 1,
        at(i - 1, j - 1) + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        least = Math.min(least, at(i - 2, j - 2) + 1);
      (rows[i] as number[])[j] = least;
    }
  }
  return at(a.length, b.length);
}

/** The nearest word there is: one letter off, or two in a long one. Itself where a word begins with it, or none is near. */
function nearest(token: string, words: ReadonlySet<string>): string {
  if (token.length < 4 || [...words].some((word) => word.startsWith(token)))
    return token;
  const most = token.length > 6 ? 2 : 1;
  let best: { word: string; off: number } | null = null;
  for (const word of words) {
    // Against the whole word, and against as much of it as was typed.
    for (const part of new Set([word, word.slice(0, token.length)])) {
      if (Math.abs(part.length - token.length) > most) continue;
      const apart = lettersApart(token, part);
      const off = apart + (part === word ? 0 : 0.5);
      if (apart <= most && (!best || off < best.off)) best = { word, off };
    }
  }
  return best?.word ?? token;
}

// ── Finding ───────────────────────────────────────────────────────────

export interface Asked {
  /** The words typed, folded; none: everything. */
  tokens: readonly string[];
  held: readonly SearchHit[];
  /** What the server found for the same words. */
  server: readonly SearchHit[];
  /** The kind of the place they came from: it wins a tie. */
  place: SearchKind | null;
  topicWords: TopicWords;
  holds?: Holds;
}

export interface Found {
  /** The best first. */
  hits: SearchHit[];
  /** The words that found them: those typed, or what they were read as. */
  tokens: readonly string[];
  /** Read as other words than were typed: those. */
  as: string | null;
}

export function find({
  tokens,
  held,
  server,
  place,
  topicWords,
  holds = HOLDS_NOTHING,
}: Asked): Found {
  const all = together(held, server);
  if (tokens.length === 0) return { hits: all, tokens, as: null };
  const fromServer = new Set(server.map((hit) => hit.key));
  const when = (hit: SearchHit) => hit.piece?.publishedAt ?? '';
  const run = (words: readonly string[]) =>
    all
      .map((hit) => {
        const own = scoreOf(hit, words, topicWords, holds);
        // Found by a name in it that is not here yet: last.
        const last = hit.kind === 'portal' && fromServer.has(hit.key) ? 0.5 : 0;
        const score = own || last;
        return { hit, score: score && score + (hit.kind === place ? 1 : 0) };
      })
      .filter(({ score }) => score > 0)
      .sort(
        (a, b) => b.score - a.score || when(b.hit).localeCompare(when(a.hit))
      )
      .map(({ hit }) => hit);

  const hits = run(tokens);
  if (hits.length > 0) return { hits, tokens, as: null };
  const words = new Set(
    all
      .flatMap((hit) =>
        weighed(hit, topicWords, holds).flatMap(([, list]) => list)
      )
      .filter((word) => word.length > 3)
  );
  const read = tokens.map((token) => nearest(token, words));
  if (read.join(' ') === tokens.join(' ')) return { hits, tokens, as: null };
  const again = run(read);
  return again.length > 0
    ? { hits: again, tokens: read, as: read.join(' ') }
    : { hits: [], tokens, as: null };
}

// ── What is said of a thing found ─────────────────────────────────────

/** The part of a description that matches, cut at whole words; '' where none of it does. */
export function partOf(
  description: string | null,
  tokens: readonly string[]
): string {
  const words = (description ?? '').split(/\s+/).filter(Boolean);
  const at = words.findIndex((word) =>
    wordsIn(word).some((bare) => tokens.some((token) => bare.startsWith(token)))
  );
  if (at < 0) return '';
  const from = Math.max(0, at - 3);
  const to = Math.min(words.length, from + 10);
  const cut = to < words.length;
  const part = words.slice(from, to).join(' ');
  return `${from > 0 ? '…' : ''}${cut ? part.replace(/[\s.,;:]+$/, '') : part}${cut ? '…' : ''}`;
}

/** Whether every word is in its title or in what stands beside it: then nothing more needs saying. */
export function saidAlready(
  hit: SearchHit,
  tokens: readonly string[],
  topicWords: TopicWords
): boolean {
  const [title, beside] = weighed(hit, topicWords, HOLDS_NOTHING);
  return tokens.every(
    (token) =>
      begins(title?.[1] ?? [], token) || begins(beside?.[1] ?? [], token)
  );
}

/** What a portal was found by, where neither its name nor what stands beside it has the word: the first stage or practice that does. */
export function heldAs(
  hit: SearchHit,
  tokens: readonly string[],
  topicWords: TopicWords,
  holds: Holds
): string | null {
  const [title, beside] = weighed(hit, topicWords, HOLDS_NOTHING);
  const wanted = tokens.filter(
    (token) =>
      !begins(title?.[1] ?? [], token) && !begins(beside?.[1] ?? [], token)
  );
  return (
    holds(hit).find((name) =>
      wanted.some((token) => begins(wordsIn(name), token))
    ) ?? null
  );
}
