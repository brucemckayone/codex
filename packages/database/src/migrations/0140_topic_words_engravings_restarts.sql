-- A topic's few words, a cover's engraving, and how often a piece was started
-- again. ADDITIVE: old code neither reads nor writes these, so this applies
-- safely before the workers deploy. The one CHECK it replaces only takes one
-- value more, so no stored row can fail it.
ALTER TABLE "orphaned_image_files" DROP CONSTRAINT "check_image_type";--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "lead_in" varchar(40);--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "cover_engraving" varchar(40);--> statement-breakpoint
ALTER TABLE "video_playback" ADD COLUMN "restarts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orphaned_image_files" ADD CONSTRAINT "check_image_type" CHECK ("orphaned_image_files"."image_type" IN ('avatar', 'logo', 'content_thumbnail', 'transcoding_artifact', 'category_cover', 'course_cover', 'course_hero', 'course_signature', 'course_engraving', 'page_image'));--> statement-breakpoint

-- The day a portal was finished, for people who finished one before anything
-- wrote it down. Written by hand: drizzle-kit knows nothing of data.
--
-- The rule a tick now follows: every practice the person sees on its path is
-- ticked. That is each live piece, published now or once, in a live stage of a
-- live portal. A portal with none is never finished (the inner joins drop it).
-- The date is the day of their last tick. Only an empty date is written, and
-- only for somebody already recorded in the portal.
UPDATE "course_enrollments" AS e
SET "completed_at" = done."at"
FROM (
	SELECT en."id", max(pc."completed_at") AS "at"
	FROM "course_enrollments" en
	JOIN "courses" c ON c."id" = en."course_id" AND c."deleted_at" IS NULL
	JOIN "course_stages" s ON s."course_id" = c."id" AND s."deleted_at" IS NULL
	JOIN "stage_practices" sp ON sp."stage_id" = s."id"
	JOIN "content" p ON p."id" = sp."content_id" AND p."deleted_at" IS NULL
		AND (p."status" = 'published' OR p."published_at" IS NOT NULL)
	LEFT JOIN "practice_completions" pc
		ON pc."user_id" = en."user_id" AND pc."content_id" = p."id"
	WHERE en."completed_at" IS NULL
	GROUP BY en."id"
	HAVING bool_and(pc."id" IS NOT NULL)
) AS done
WHERE done."id" = e."id";
