CREATE TABLE "logbook_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"ocr_model" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "logbook_pages_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
ALTER TABLE "logbook_pages" ADD CONSTRAINT "logbook_pages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jumps" ADD CONSTRAINT "jumps_ocr_source_id_logbook_pages_id_fk" FOREIGN KEY ("ocr_source_id") REFERENCES "public"."logbook_pages"("id") ON DELETE set null ON UPDATE no action;