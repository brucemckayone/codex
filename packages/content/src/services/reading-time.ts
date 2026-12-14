/**
 * An article's reading time, for the public list's cards (Codex-4mxee.5):
 * "9 min read", from the body the list read already holds, by the reader's
 * own rule (`@codex/constants` READING_WORDS_PER_MINUTE, READING_MIN_SECONDS).
 */
import {
  READING_MIN_SECONDS,
  READING_WORDS_PER_MINUTE,
} from '@codex/constants';
import { extractPlainText } from '@codex/validation';

/**
 * Seconds to read an article's stored body: the TipTap doc
 * (`content_body_json`), else the legacy text or HTML (`content_body`), its
 * tags left out. Null with nothing written.
 */
export function articleReadingSeconds(body: {
  contentBody?: string | null;
  contentBodyJson?: Record<string, unknown> | null;
}): number | null {
  const text = body.contentBodyJson
    ? extractPlainText(JSON.stringify(body.contentBodyJson))
    : extractPlainText(body.contentBody).replace(/<[^<>]*>/g, ' ');
  const words = text.split(/\s+/).filter(Boolean).length;
  if (words === 0) return null;
  return Math.max(
    READING_MIN_SECONDS,
    Math.round((words / READING_WORDS_PER_MINUTE) * 60)
  );
}
