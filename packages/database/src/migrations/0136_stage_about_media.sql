ALTER TABLE "course_stages" ADD COLUMN "about" text;--> statement-breakpoint
ALTER TABLE "course_stages" ADD COLUMN "media_id" uuid;--> statement-breakpoint
ALTER TABLE "course_stages" ADD CONSTRAINT "course_stages_media_id_media_items_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media_items"("id") ON DELETE set null ON UPDATE no action;