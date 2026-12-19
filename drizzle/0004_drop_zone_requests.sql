ALTER TABLE "drop_zones" ADD COLUMN "verified_at" timestamp with time zone DEFAULT now();--> statement-breakpoint
ALTER TABLE "drop_zones" ADD COLUMN "request_sent_at" timestamp with time zone;