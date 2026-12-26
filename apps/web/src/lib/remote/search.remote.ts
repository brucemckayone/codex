/**
 * The search screen's two reads (Org Home epic 7, Codex-4mxee.7.1). Composed
 * in `$lib/server/search`; see it for what each holds and how each fails.
 */
import {
  createSearchQuerySchema,
  SEARCH_MAX_QUERY_LENGTH,
} from '@codex/validation';
import { z } from 'zod';
import { getRequestEvent, query } from '$app/server';
import { createServerApi } from '$lib/server/api';
import { readSearch, readSearchStart } from '$lib/server/search';

const kindSchema = z.enum(['video', 'audio', 'written']);

/** Before you type: the topics, makers and popular of where you are, the ask. */
export const getSearchStart = query(
  z.object({
    orgId: z.string().uuid(),
    kind: kindSchema.nullable().optional(),
    topic: z.string().min(1).max(200).nullable().optional(),
    visitor: z.boolean().optional(),
  }),
  async (input) => {
    const { platform, cookies } = getRequestEvent();
    return readSearchStart(createServerApi(platform, cookies), input);
  }
);

/** As you type: the pieces and portals that hold the words (gated, floored); with none, a pick. */
export const searchOrg = query(
  z.object({
    orgId: z.string().uuid(),
    // Trimmed and capped as every search input is (createSearchQuerySchema);
    // the 3-character floor stays the client's and readSearch's gate.
    q: createSearchQuerySchema(SEARCH_MAX_QUERY_LENGTH),
    kind: z.enum(['video', 'audio', 'written', 'portal']).nullable().optional(),
    topic: z.string().min(1).max(200).nullable().optional(),
    maker: z.string().min(1).max(200).nullable().optional(),
  }),
  async (input) => {
    const { platform, cookies } = getRequestEvent();
    return readSearch(createServerApi(platform, cookies), input);
  }
);
