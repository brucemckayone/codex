/**
 * The Front's one browser read (Codex-4mxee.12.1, 12.4): a free piece's
 * 30-second preview, asked when "Play a preview" is pressed.
 *
 * Asked with NO session: the preview is for anyone, and the answer is the
 * same for everyone (content-api `GET /api/access/content/:id/preview`,
 * `auth: 'none'`, the `streaming` rate limit). A command, not a query: it is
 * pressed, once, and nothing on the page waits on it.
 */

import { z } from 'zod';
import { command, getRequestEvent } from '$app/server';
import { createServerApi } from '$lib/server/api';

export const requestFreePreview = command(
  z.string().uuid(),
  async (contentId) => {
    const { platform } = getRequestEvent();
    return createServerApi(platform).access.freePreview(contentId);
  }
);
