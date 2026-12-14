/**
 * Plain text extraction from TipTap JSON documents.
 *
 * Used by backend services (Stripe checkout descriptions, email excerpts)
 * and frontend components (content cards, meta descriptions).
 */

/**
 * Extract plain text from a TipTap JSON document.
 *
 * Returns the original string if it's not valid TipTap JSON.
 * Returns empty string for null/undefined input.
 */
export function extractPlainText(value: string | null | undefined): string {
  if (!value) return '';
  const doc = parseTiptapDoc(value);
  if (!doc) return value;
  return extractTextFromNodes(Array.isArray(doc.content) ? doc.content : []);
}

/**
 * A serialised TipTap document, parsed, or null when `value` is not one:
 * legacy text or HTML, or JSON of another shape. The one test of "is this
 * body a doc" (Codex-a6ofh.2.1). ContentService picks the column it stores a
 * body in by it, and publish judges the body by it, so a body is never read
 * one way when saved and another when published.
 */
export function parseTiptapDoc(value: string): Record<string, unknown> | null {
  if (!value.startsWith('{')) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object') return null;
    const doc = parsed as Record<string, unknown>;
    return doc.type === 'doc' ? doc : null;
  } catch {
    return null;
  }
}

/** Words a minute an article is read at. */
const READING_WORDS_PER_MINUTE = 250;

/**
 * An article's reading time, in seconds, from its plain text: 250 words a
 * minute, at least a minute once anything is written; 0 for none. The one
 * rule: the reader writes it as the length of what it has read, a catalogue
 * row carries it (`articleReadingSeconds`), and the studio editor shows it.
 */
export function readingSeconds(plainText: string): number {
  const words = plainText.split(/\s+/).filter(Boolean).length;
  return words === 0
    ? 0
    : Math.max(60, Math.round((words / READING_WORDS_PER_MINUTE) * 60));
}

/**
 * An article's reading time from its stored body: the TipTap doc
 * (`content_body_json`), else the legacy text or HTML (`content_body`), its
 * tags, scripts and styles left out. 0 for no body.
 */
export function articleReadingSeconds(body: {
  contentBody?: string | null;
  contentBodyJson?: Record<string, unknown> | null;
}): number {
  const doc = body.contentBodyJson;
  if (doc && typeof doc === 'object') {
    return readingSeconds(
      extractTextFromNodes(Array.isArray(doc.content) ? doc.content : [])
    );
  }
  const raw = body.contentBody;
  if (!raw) return 0;
  const parsed = parseTiptapDoc(raw);
  if (parsed) {
    return readingSeconds(
      extractTextFromNodes(Array.isArray(parsed.content) ? parsed.content : [])
    );
  }
  return readingSeconds(stripScriptsAndStyles(raw).replace(/<[^<>]*>/g, ' '));
}

/**
 * Whether an article body has something to read: some text, or an image
 * (Codex-a6ofh.2.1). An emptied editor still saves a document, a doc holding
 * one empty paragraph, so a length test would pass it. Publishing refuses an
 * article without one, and the studio's Write step is to count as done only
 * with one: both ask here, so the two can't disagree.
 *
 * Takes the TipTap doc (the `content_body_json` column) or a string: a
 * serialised doc, as the editor sends it, or legacy text or HTML (the
 * `content_body` column).
 */
export function hasArticleBody(
  value: string | Record<string, unknown> | null | undefined
): boolean {
  if (!value) return false;
  if (typeof value === 'object') return isReadableDoc(value);
  const doc = parseTiptapDoc(value);
  if (doc) return isReadableDoc(doc);
  if (/<img\b/i.test(value)) return true;
  // What the renderer would show: a script's or style's contents never, an
  // entity space as a space. Linear on any input (review, Codex-a6ofh.2.1):
  // `/<[^>]*>/` and a lazy block regex rescan to the end from every opener
  // left unclosed, which is quadratic, and this runs inside publish's lock.
  const text = stripScriptsAndStyles(value)
    .replace(/<[^<>]*>/g, '')
    .replace(/&(?:nbsp|#160|#x0*a0);/gi, ' ');
  return !isBlank(text);
}

/**
 * `value` without its script and style blocks. One scan: each opener is
 * found from where the last block ended, then its own closer, so no
 * character is read twice. An unclosed block runs to the end, as a browser
 * reads it, so nothing after it shows.
 */
function stripScriptsAndStyles(value: string): string {
  const opener = /<(script|style)(?![\w-])/gi;
  let out = '';
  let at = 0;
  for (let open = opener.exec(value); open; open = opener.exec(value)) {
    out += value.slice(at, open.index);
    const closer = new RegExp(`</${open[1]}`, 'gi');
    closer.lastIndex = opener.lastIndex;
    if (!closer.exec(value)) return out;
    const end = value.indexOf('>', closer.lastIndex);
    at = end === -1 ? value.length : end + 1;
    opener.lastIndex = at;
  }
  return out + value.slice(at);
}

/** Nothing but whitespace, an NBSP or a zero-width character. */
function isBlank(text: string): boolean {
  return text.replace(/[\u200B-\u200D\uFEFF]/g, '').trim() === '';
}

function isReadableDoc(doc: Record<string, unknown>): boolean {
  return Array.isArray(doc.content) && hasReadableNode(doc.content);
}

/** Whether any node in the tree is non-blank text or an image. */
function hasReadableNode(nodes: unknown[]): boolean {
  return nodes.some((node) => {
    if (!node || typeof node !== 'object') return false;
    const n = node as Record<string, unknown>;
    if (n.type === 'image') return true;
    if (n.type === 'text' && typeof n.text === 'string' && !isBlank(n.text)) {
      return true;
    }
    return Array.isArray(n.content) && hasReadableNode(n.content);
  });
}

/** Recursively walk TipTap node tree and concatenate text nodes. */
function extractTextFromNodes(nodes: unknown[]): string {
  const parts: string[] = [];

  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const n = node as Record<string, unknown>;

    if (n.type === 'text' && typeof n.text === 'string') {
      parts.push(n.text);
    }

    if (Array.isArray(n.content)) {
      const childText = extractTextFromNodes(n.content);
      if (childText) parts.push(childText);
    }
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}
