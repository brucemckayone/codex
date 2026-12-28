CREATE TABLE "portal_addresses" (
	"organization_id" uuid NOT NULL,
	"slug" varchar(160) NOT NULL,
	"course_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_addresses_organization_id_slug_pk" PRIMARY KEY("organization_id","slug")
);
--> statement-breakpoint
CREATE TABLE "portal_drafts" (
	"course_id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"doc" jsonb,
	"rev" integer DEFAULT 0 NOT NULL,
	"published_rev" integer,
	"changes" integer DEFAULT 0 NOT NULL,
	"saved_by" text,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "check_portal_draft_numbers" CHECK ("portal_drafts"."rev" >= 0 AND "portal_drafts"."changes" >= 0 AND ("portal_drafts"."published_rev" IS NULL OR "portal_drafts"."published_rev" <= "portal_drafts"."rev"))
);
--> statement-breakpoint
DROP INDEX "uq_course_stages_course_sort";--> statement-breakpoint
-- Two steps on purpose, where the generator writes one. A column added WITH
-- the default would give every row that is there today's date, as if each
-- membership had begun to open its portals now. NULL says "before anybody
-- wrote it down", and is read as older than anything.
ALTER TABLE "course_tier_access" ADD COLUMN "created_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "course_tier_access" ALTER COLUMN "created_at" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "course_tier_access" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "course_stages" ADD COLUMN "retired_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "page" varchar(60);--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "page_choices" jsonb;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "words" jsonb;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "search_words" jsonb;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "picture_sizes" jsonb;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "on_front" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "sale_ended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "old_page_id" uuid;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "old_page_words" jsonb;--> statement-breakpoint
ALTER TABLE "stage_practices" ADD COLUMN "try_it" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "stage_practices" ADD COLUMN "retired_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "portal_addresses" ADD CONSTRAINT "portal_addresses_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_addresses" ADD CONSTRAINT "portal_addresses_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_drafts" ADD CONSTRAINT "portal_drafts_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_drafts" ADD CONSTRAINT "portal_drafts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_drafts" ADD CONSTRAINT "portal_drafts_saved_by_users_id_fk" FOREIGN KEY ("saved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_portal_addresses_course_id" ON "portal_addresses" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "idx_portal_drafts_org_id" ON "portal_drafts" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_courses_old_page_id" ON "courses" USING btree ("old_page_id") WHERE "courses"."old_page_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_course_stages_course_sort" ON "course_stages" USING btree ("course_id","sort_order") WHERE "course_stages"."deleted_at" IS NULL AND "course_stages"."retired_at" IS NULL;
