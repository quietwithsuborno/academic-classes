-- Text an Admin writes: Bangla is required, English is optional.
CREATE DOMAIN platform.localized_text AS jsonb CHECK (
  VALUE IS NULL OR coalesce(
    jsonb_typeof(VALUE) = 'object'
    AND jsonb_typeof(VALUE -> 'bn') = 'string' AND btrim(VALUE ->> 'bn') <> ''
    AND (NOT VALUE ? 'en' OR (jsonb_typeof(VALUE -> 'en') = 'string' AND btrim(VALUE ->> 'en') <> ''))
    AND VALUE - 'bn' - 'en' = '{}'::jsonb,
  false)
);
--> statement-breakpoint
CREATE TABLE "platform"."files" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"purpose" text NOT NULL,
	"object_key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"content_type" text,
	"byte_size" integer,
	"width" integer,
	"height" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone,
	"deleting_at" timestamp with time zone,
	"usable_as" text GENERATED ALWAYS AS (case when status = 'used' then purpose end) STORED,
	CONSTRAINT "files_object_key_key" UNIQUE("object_key"),
	CONSTRAINT "files_id_usable_as_key" UNIQUE("id","usable_as"),
	CONSTRAINT "files_purpose_check" CHECK ("platform"."files"."purpose" in ('courseImage', 'gradeIcon', 'mentorPhoto', 'banner')),
	CONSTRAINT "files_status_check" CHECK ("platform"."files"."status" in ('pending', 'ready', 'used', 'deleting')),
	CONSTRAINT "files_content_type_check" CHECK ("platform"."files"."content_type" in ('image/jpeg', 'image/png', 'image/webp')),
	CONSTRAINT "files_byte_size_check" CHECK ("platform"."files"."byte_size" > 0),
	CONSTRAINT "files_width_check" CHECK ("platform"."files"."width" > 0),
	CONSTRAINT "files_height_check" CHECK ("platform"."files"."height" > 0),
	CONSTRAINT "files_deleting_check" CHECK (("platform"."files"."status" = 'deleting') = ("platform"."files"."deleting_at" is not null)),
	CONSTRAINT "files_checked_check" CHECK ("platform"."files"."status" not in ('ready', 'used') or num_nonnulls("platform"."files"."ready_at", "platform"."files"."content_type", "platform"."files"."byte_size", "platform"."files"."width", "platform"."files"."height") = 5)
);
--> statement-breakpoint
CREATE INDEX "files_cleanup_idx" ON "platform"."files" USING btree ("status","created_at") WHERE "platform"."files"."status" <> 'used';
--> statement-breakpoint
CREATE FUNCTION platform.guard_file() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'deleting' THEN
      RAISE 'Remove the stored object first' USING ERRCODE = '23514', CONSTRAINT = 'files_delete_check';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.purpose <> OLD.purpose OR (OLD.status = 'deleting' AND NEW.status <> 'deleting') THEN
    RAISE 'This file cannot change like that' USING ERRCODE = '23514', CONSTRAINT = 'files_change_check';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER guard_file BEFORE UPDATE OR DELETE ON platform.files
  FOR EACH ROW EXECUTE FUNCTION platform.guard_file();
