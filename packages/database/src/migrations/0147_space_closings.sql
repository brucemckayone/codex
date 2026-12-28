CREATE TABLE "space_closing_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"subscription_id" uuid,
	"course_subscription_id" uuid,
	"was_set_to_end" boolean DEFAULT false NOT NULL,
	"state" varchar(16) DEFAULT 'listed' NOT NULL,
	"ended_at" timestamp with time zone,
	"set_to_end_by_member" boolean DEFAULT false NOT NULL,
	"money" varchar(16),
	"days_left" integer DEFAULT 0 NOT NULL,
	"refund_cents" integer DEFAULT 0 NOT NULL,
	"refund_parts" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"claimed_until" timestamp with time zone,
	"held_reason" varchar(64),
	"last_error_id" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "check_space_closing_plans_one_plan" CHECK (("space_closing_plans"."subscription_id" IS NULL) <> ("space_closing_plans"."course_subscription_id" IS NULL)),
	CONSTRAINT "check_space_closing_plans_state" CHECK ("space_closing_plans"."state" IN ('listed', 'ended', 'paid_back', 'told')),
	CONSTRAINT "check_space_closing_plans_ended_at" CHECK (("space_closing_plans"."state" = 'listed') = ("space_closing_plans"."ended_at" IS NULL)),
	CONSTRAINT "check_space_closing_plans_money" CHECK (("space_closing_plans"."state" IN ('paid_back', 'told')) = ("space_closing_plans"."money" IS NOT NULL) AND ("space_closing_plans"."money" IS NULL OR "space_closing_plans"."money" IN ('paid_back', 'nothing', 'due_dropped', 'own_choice', 'bank_decides', 'credit'))),
	CONSTRAINT "check_space_closing_plans_amounts" CHECK ("space_closing_plans"."days_left" >= 0 AND "space_closing_plans"."refund_cents" >= 0 AND ("space_closing_plans"."refund_cents" = 0) = (cardinality("space_closing_plans"."refund_parts") = 0))
);
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "closing_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "closing_by_user_id" text;--> statement-breakpoint
ALTER TABLE "space_closing_plans" ADD CONSTRAINT "space_closing_plans_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "space_closing_plans" ADD CONSTRAINT "space_closing_plans_subscription_id_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."subscriptions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "space_closing_plans" ADD CONSTRAINT "space_closing_plans_course_subscription_id_course_subscriptions_id_fk" FOREIGN KEY ("course_subscription_id") REFERENCES "public"."course_subscriptions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_space_closing_plans_subscription" ON "space_closing_plans" USING btree ("subscription_id") WHERE "space_closing_plans"."subscription_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_space_closing_plans_course_subscription" ON "space_closing_plans" USING btree ("course_subscription_id") WHERE "space_closing_plans"."course_subscription_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_space_closing_plans_open" ON "space_closing_plans" USING btree ("organization_id","created_at") WHERE "space_closing_plans"."state" <> 'told';--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_closing_by_user_id_users_id_fk" FOREIGN KEY ("closing_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;