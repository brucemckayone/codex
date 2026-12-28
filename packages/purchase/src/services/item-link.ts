/**
 * Where a purchase's item is found on the web app, from the rows
 * `PurchaseService.findItemLink` reads for an email's link.
 *
 * An item that has no page any more (taken down, or back in draft) leaves its
 * buyer in the space that sold it, in their library there. Only one that is of
 * no space, or whose space is gone, has nowhere of its own.
 */
import { CONTENT_STATUS } from '@codex/constants';
import type { PurchaseItemLink } from '../types';

/** A row's soft delete. */
interface Live {
  deletedAt: Date | null;
}

type Space = Live & { slug: string };

/** Their library in the space, or null when the space is gone too. */
const libraryOf = (space: Space): PurchaseItemLink | null =>
  space.deletedAt ? null : { kind: 'library', organizationSlug: space.slug };

/**
 * A content item's page: on its org as it is now, or, for personal content, on
 * its creator's profile.
 */
export function contentItemLink(
  item: Live & {
    id: string;
    slug: string;
    organization: Space | null;
    creator: (Live & { username: string | null }) | null;
  }
): PurchaseItemLink | null {
  const { organization, creator } = item;
  if (organization) {
    if (item.deletedAt || organization.deletedAt) {
      return libraryOf(organization);
    }
    return {
      kind: 'org_content',
      contentId: item.id,
      slug: item.slug,
      organizationSlug: organization.slug,
    };
  }
  if (item.deletedAt || !creator?.username || creator.deletedAt) return null;
  return {
    kind: 'personal_content',
    contentId: item.id,
    slug: item.slug,
    creatorUsername: creator.username,
  };
}

/**
 * A course's dashboard on its org. One archived or back in draft opens only
 * for someone who may still enter it, and a receipt can outlive that (a
 * refund), so it is not linked.
 */
export function courseItemLink(
  course: Live & {
    id: string;
    slug: string;
    status: string;
    organization: Space;
  }
): PurchaseItemLink | null {
  const { organization } = course;
  if (
    course.deletedAt ||
    organization.deletedAt ||
    course.status !== CONTENT_STATUS.PUBLISHED
  ) {
    return libraryOf(organization);
  }
  return {
    kind: 'course',
    courseId: course.id,
    slug: course.slug,
    organizationSlug: organization.slug,
  };
}
