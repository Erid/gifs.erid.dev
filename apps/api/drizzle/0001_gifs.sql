CREATE TABLE "gifs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"name" text NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"share_token" text,
	CONSTRAINT "gifs_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "gifs_share_token_unique" UNIQUE("share_token")
);
--> statement-breakpoint
ALTER TABLE "gifs" ADD CONSTRAINT "gifs_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gifs_owner_created_idx" ON "gifs" USING btree ("owner_id","created_at" DESC NULLS LAST);