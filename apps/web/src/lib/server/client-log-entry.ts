/**
 * One client log record, as POST /api/client-log accepts it (Codex-l2c48.7).
 *
 * Server-only: the browser builds records (`$lib/client-log`) and never
 * parses one, so the schema lives here, and the browser's log sink, which
 * every page loads, takes only its type (Codex-4mxee.10.17: the schema built
 * at load put zod on every page).
 */
import { z } from 'zod';
import { CLIENT_LOG_MESSAGE_MAX } from '$lib/client-log';

/** One record, as the browser sends it and the server accepts it. */
export const clientLogEntrySchema = z.object({
  level: z.enum(['warn', 'error']),
  message: z.string().min(1).max(CLIENT_LOG_MESSAGE_MAX),
  /** Epoch ms in the browser; bounded so the server's toISOString cannot throw. */
  at: z.number().int().min(0).max(8_640_000_000_000_000),
  /** `location.pathname`: no query, no fragment. */
  path: z.string().max(512),
  /** Records this tab dropped (throttled) since the last one it sent. */
  dropped: z.number().int().min(0),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type ClientLogEntry = z.infer<typeof clientLogEntrySchema>;
