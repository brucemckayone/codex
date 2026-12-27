/**
 * Signing in and joining as a space's look draws them: the shell and its five
 * forms, one file, read only on the address of a space that has the look.
 *
 * Apart from `./pages`: these pages stand outside the space's own layout, so
 * they have no org in their params and no frame that links their styles. The
 * shell links its own.
 *
 * It can never cost somebody the way in. Where it cannot be read, they have
 * today's page.
 */
import { logger } from '$lib/observability';
import { mayChooseLook } from './look';
import { LOOK_PREVIEW } from './preview';
import { type Depends, type Org, shownLook } from './shown';

export type Joining = Awaited<
  ReturnType<typeof import('./drawn/joining/all').joining>
>;

export async function joiningHere(
  event: { depends: Depends },
  org: Org
): Promise<Joining | null> {
  if (!mayChooseLook(org?.slug)) return null;
  event.depends(LOOK_PREVIEW);
  if (shownLook(org) !== 'drawn') return null;
  try {
    return await (await import('./drawn/joining/all')).joining();
  } catch (error) {
    logger.warn('look.joining_not_read', { error: String(error) });
    return null;
  }
}
