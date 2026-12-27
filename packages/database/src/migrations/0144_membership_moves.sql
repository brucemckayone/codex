CREATE TABLE "membership_moves" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subscription_id" uuid NOT NULL,
	"from_tier_id" uuid NOT NULL,
	"moved_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "membership_moves" ADD CONSTRAINT "membership_moves_subscription_id_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."subscriptions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_moves" ADD CONSTRAINT "membership_moves_from_tier_id_subscription_tiers_id_fk" FOREIGN KEY ("from_tier_id") REFERENCES "public"."subscription_tiers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_membership_moves_subscription" ON "membership_moves" USING btree ("subscription_id","moved_at");--> statement-breakpoint
CREATE INDEX "idx_membership_moves_from_tier" ON "membership_moves" USING btree ("from_tier_id");--> statement-breakpoint
-- Written by hand: what somebody was on before each move, by the database
-- itself, whoever writes the subscription. It only ever adds a row here, so a
-- payment's own write can't fail for it: the two rows it names are there, for
-- the subscription is being written and its tier can't be deleted while it is.
CREATE OR REPLACE FUNCTION record_membership_move()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO membership_moves (subscription_id, from_tier_id)
  VALUES (OLD.id, OLD.tier_id);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS trigger_record_membership_move ON subscriptions;
--> statement-breakpoint
-- UPDATE OF fires whenever the column is in the SET list, changed or not.
CREATE TRIGGER trigger_record_membership_move
  AFTER UPDATE OF tier_id ON subscriptions
  FOR EACH ROW
  WHEN (OLD.tier_id IS DISTINCT FROM NEW.tier_id)
  EXECUTE FUNCTION record_membership_move();
