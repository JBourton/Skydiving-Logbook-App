CREATE TYPE "public"."qualification_kind" AS ENUM('licence', 'grade');--> statement-breakpoint
CREATE TABLE "qualifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" "qualification_kind" NOT NULL,
	"code" text NOT NULL,
	"awarded_on" date NOT NULL,
	"awarded_by" text,
	"jump_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "qualifications_user_kind_code_unique" UNIQUE("user_id","kind","code")
);
--> statement-breakpoint
CREATE TABLE "sign_offs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"qualification_code" text NOT NULL,
	"item_key" text NOT NULL,
	"signed_on" date NOT NULL,
	"signed_by" text,
	"jump_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sign_offs_user_item_unique" UNIQUE("user_id","qualification_code","item_key")
);
--> statement-breakpoint
ALTER TABLE "qualifications" ADD CONSTRAINT "qualifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qualifications" ADD CONSTRAINT "qualifications_jump_id_jumps_id_fk" FOREIGN KEY ("jump_id") REFERENCES "public"."jumps"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sign_offs" ADD CONSTRAINT "sign_offs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sign_offs" ADD CONSTRAINT "sign_offs_jump_id_jumps_id_fk" FOREIGN KEY ("jump_id") REFERENCES "public"."jumps"("id") ON DELETE set null ON UPDATE no action;