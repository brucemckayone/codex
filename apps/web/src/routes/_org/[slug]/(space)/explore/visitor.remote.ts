/**
 * Explore's reads for a visitor, asked for by the browser: for somebody signed
 * in and not joined, on a move. The page's load cannot tell them from somebody
 * inside without asking four more questions about them, on every move of
 * everybody inside; their browser holds the answer (`+page.ts`).
 *
 * All of it is public, and the same for whoever asks.
 */
import { z } from 'zod';
import { command, getRequestEvent } from '$app/server';
import { requestApi } from '$lib/server/request-reads';
import { readForVisitor } from './visitor.server';

export const readVisitorNow = command(
  z.object({
    id: z.string().uuid(),
    slug: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[a-z0-9-]+$/),
  }),
  (org) => readForVisitor({ api: requestApi(getRequestEvent()), org })
);
