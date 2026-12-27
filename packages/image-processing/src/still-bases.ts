/**
 * The base key each caller-owned still lives under, for one entity. Every
 * folder of that still sits directly in it (Codex-kk9nv.5), and an upload from
 * before then has its files in it. One definition, so the code that writes a
 * folder and the sweep that decides one cannot disagree about where it is.
 * The avatar and content-thumbnail bases are @codex/transcoding's
 * `getUserAvatarBaseKey` and `getContentThumbnailBaseKey`.
 */

/** The stills whose DB write the caller owns, by image type. */
export const CALLER_OWNED_STILL_BASE = {
  category_cover: (categoryId: string) => `categories/${categoryId}/cover`,
  course_cover: (courseId: string) => `courses/${courseId}/cover`,
  course_hero: (courseId: string) => `courses/${courseId}/hero`,
  course_signature: (courseId: string) => `courses/${courseId}/signature`,
  course_guide: (courseId: string) => `courses/${courseId}/guide`,
  stage_picture: (stageId: string) => `course-stages/${stageId}/picture`,
} as const;
