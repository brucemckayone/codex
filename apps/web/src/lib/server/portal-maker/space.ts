/**
 * What every request of the portal maker begins with, and how it answers. In a
 * file of its own: a `.remote.ts` may export remote functions alone.
 */
import type { PortalChangedElsewhere } from '@codex/shared-types';
import { error } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import { ApiError } from '$lib/api/errors';
import { lookOf } from '$lib/look/look';
import type { createServerApi } from '$lib/server/api';
import { requestApi } from '$lib/server/request-reads';
import { getSubdomainContext } from '$lib/utils/subdomain';

type PortalApi = ReturnType<typeof createServerApi>['portals'];

/** The space this address is, and whether its pages are drawn ones. */
export async function thisSpace(): Promise<{
  id: string;
  draws: boolean;
  portals: PortalApi;
}> {
  const event = getRequestEvent();
  const context = getSubdomainContext(event.url.hostname);
  if (context.type !== 'organization')
    error(400, 'Portals are made within a space');
  const api = requestApi(event);
  const org = await api.org.getPublicInfo(context.slug);
  if (!org?.id) error(404, 'This space was not found');
  return { id: org.id, draws: lookOf(org) === 'drawn', portals: api.portals };
}

/**
 * Done, or not and why. `message` is in the server's own words, for its creator
 * to read. It is an answer, and only what is no answer is thrown: a server that
 * can't be reached, or that broke.
 */
export type Kept<T> = ({ ok: true } & T) | { ok: false; message?: string };

const isRefusal = (cause: unknown): cause is ApiError =>
  ApiError.isApiError(cause) &&
  cause.status >= 400 &&
  cause.status < 500 &&
  // Ours, for a worker that took too long.
  cause.status !== 408;

/**
 * What a worker's schema refuses has one heading for all of it ("Invalid
 * request data"), and says what is wrong in a list among its details.
 */
function wordsOf({ details, message }: ApiError): string {
  const faults = (details as { details?: unknown } | undefined)?.details;
  const [first] = Array.isArray(faults) ? faults : [];
  return typeof first?.message === 'string' ? first.message : message;
}

export async function kept<T extends object>(
  work: () => Promise<T>
): Promise<Kept<T>> {
  try {
    return { ok: true, ...(await work()) };
  } catch (cause) {
    if (isRefusal(cause)) return { ok: false, message: wordsOf(cause) };
    throw cause;
  }
}

/** Who saved this portal since it was read here, when that is why it was refused. */
export function changedElsewhere(
  cause: unknown
): PortalChangedElsewhere | null {
  if (!ApiError.isApiError(cause) || cause.status !== 412) return null;
  const { rev, by, at } = (cause.details ??
    {}) as Partial<PortalChangedElsewhere>;
  return typeof rev === 'number' ? { rev, by: by ?? null, at: at ?? '' } : null;
}
