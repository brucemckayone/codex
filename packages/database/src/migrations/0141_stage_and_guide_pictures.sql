-- A stage's own picture and the guide's photograph. ADDITIVE: old code neither
-- reads nor writes these, so this applies safely before the workers deploy. The
-- two CHECKs it replaces only take more values, so no stored row can fail them.
ALTER TABLE "orphaned_image_files" DROP CONSTRAINT "check_image_type";--> statement-breakpoint
ALTER TABLE "orphaned_image_files" DROP CONSTRAINT "check_entity_type";--> statement-breakpoint
ALTER TABLE "course_stages" ADD COLUMN "picture_key" varchar(500);--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "guide_picture_key" varchar(500);--> statement-breakpoint
ALTER TABLE "orphaned_image_files" ADD CONSTRAINT "check_image_type" CHECK ("orphaned_image_files"."image_type" IN ('avatar', 'logo', 'content_thumbnail', 'transcoding_artifact', 'category_cover', 'course_cover', 'course_hero', 'course_signature', 'course_engraving', 'course_guide', 'stage_picture', 'page_image'));--> statement-breakpoint
ALTER TABLE "orphaned_image_files" ADD CONSTRAINT "check_entity_type" CHECK ("orphaned_image_files"."original_entity_type" IS NULL OR "orphaned_image_files"."original_entity_type" IN ('user', 'organization', 'content', 'media_item', 'category', 'course', 'course_stage', 'landing_page'));