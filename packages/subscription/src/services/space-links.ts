/**
 * Where an email about a membership, or about a portal's own plan, sends its
 * reader: to the space it is of.
 *
 * A member lives in the space, on its own address, and looks after what they
 * pay for there. The platform's account pages list every space's plans at
 * once and were where these emails led. The address is built from the space
 * itself and never from the platform's, so no caller can hand one in.
 */
import type { dbHttp } from '@codex/database';
import { organizations } from '@codex/database/schema';
import { NotFoundError } from '@codex/service-errors';
import {
  buildOrgManageUrl,
  buildOrgUrlFromEnv,
  isEnvName,
  MANAGE_PATH,
} from '@codex/urls';
import { eq } from 'drizzle-orm';

export interface SpaceLinks {
  /** Their plan, their card and their receipts, once they are signed in. */
  manage: string;
  /** The plans the space sells, open to anybody. */
  plans: string;
}

export async function spaceLinks(
  db: Pick<typeof dbHttp, 'select'>,
  environment: string,
  organizationId: string
): Promise<SpaceLinks> {
  const [space] = await db
    .select({ slug: organizations.slug })
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);
  // A subscription's row holds its space by a foreign key, and a space that is
  // taken down keeps its row.
  if (!space) {
    throw new NotFoundError('Organization not found', { organizationId });
  }
  return {
    manage: buildOrgManageUrl(environment, space.slug),
    plans: inSpace(environment, space.slug, '/pricing'),
  };
}

/** `path` on a space, by a worker's `ENVIRONMENT` (see `buildOrgManageUrl`). */
const inSpace = (environment: string, slug: string, path: string): string =>
  buildOrgUrlFromEnv(
    isEnvName(environment) ? environment : 'production',
    slug,
    path
  );

/**
 * Where a portal's subscriber looks after its plan. A course may belong to no
 * space: then it is the platform's own page, the only one that lists it.
 */
export function courseManageUrl(
  environment: string,
  orgSlug: string | null,
  platform: string | undefined
): string {
  return orgSlug
    ? buildOrgManageUrl(environment, orgSlug)
    : `${platform ?? ''}${MANAGE_PATH}`;
}

/** The course's page in its space, where its plan is sold, or that space's home. */
export function coursePageUrl(
  environment: string,
  course: { courseSlug: string; courseGone: boolean; orgSlug: string | null },
  platform: string | undefined
): string {
  return course.orgSlug
    ? inSpace(
        environment,
        course.orgSlug,
        course.courseGone ? '/' : `/journeys/${course.courseSlug}`
      )
    : courseManageUrl(environment, null, platform);
}
