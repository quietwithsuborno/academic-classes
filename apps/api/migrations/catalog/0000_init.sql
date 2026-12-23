CREATE SCHEMA "catalog";
--> statement-breakpoint
CREATE TABLE "catalog"."course_drafts" (
	"course_id" uuid NOT NULL,
	"part" text NOT NULL,
	"value" jsonb,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "course_drafts_course_id_part_pk" PRIMARY KEY("course_id","part"),
	CONSTRAINT "course_drafts_part_check" CHECK ("catalog"."course_drafts"."part" in ('content', 'listing')),
	CONSTRAINT "course_drafts_value_check" CHECK (jsonb_typeof("catalog"."course_drafts"."value") = 'object')
);
--> statement-breakpoint
CREATE TABLE "catalog"."course_faqs" (
	"course_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"question" "platform"."localized_text" NOT NULL,
	"answer" "platform"."localized_text" NOT NULL,
	CONSTRAINT "course_faqs_course_id_position_pk" PRIMARY KEY("course_id","position")
);
--> statement-breakpoint
CREATE TABLE "catalog"."course_features" (
	"course_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"text" "platform"."localized_text" NOT NULL,
	CONSTRAINT "course_features_course_id_position_pk" PRIMARY KEY("course_id","position")
);
--> statement-breakpoint
CREATE TABLE "catalog"."course_mentors" (
	"course_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"mentor_id" uuid NOT NULL,
	CONSTRAINT "course_mentors_course_id_mentor_id_pk" PRIMARY KEY("course_id","mentor_id"),
	CONSTRAINT "course_mentors_course_id_position_key" UNIQUE("course_id","position")
);
--> statement-breakpoint
CREATE TABLE "catalog"."course_slugs" (
	"slug" text PRIMARY KEY NOT NULL,
	"course_id" uuid NOT NULL,
	CONSTRAINT "course_slugs_slug_course_id_key" UNIQUE("slug","course_id"),
	CONSTRAINT "course_slugs_slug_check" CHECK ("catalog"."course_slugs"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "catalog"."course_teachers" (
	"course_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role_grant" integer NOT NULL,
	"assigned_by" uuid NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_teachers_course_id_user_id_pk" PRIMARY KEY("course_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "catalog"."courses" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"slug" text,
	"grade_id" uuid NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"title" "platform"."localized_text" NOT NULL,
	"description" "platform"."localized_text",
	"image_file_id" uuid,
	"image_purpose" text GENERATED ALWAYS AS ('courseImage') STORED,
	"overview_video_id" text,
	"price_taka" integer,
	"display" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"position" integer,
	"first_published_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "courses_image_file_id_key" UNIQUE("image_file_id"),
	CONSTRAINT "courses_status_check" CHECK ("catalog"."courses"."status" in ('draft', 'published', 'archived', 'discarded')),
	CONSTRAINT "courses_overview_video_id_check" CHECK ("catalog"."courses"."overview_video_id" ~ '^[A-Za-z0-9_-]{11}$'),
	CONSTRAINT "courses_price_taka_check" CHECK ("catalog"."courses"."price_taka" >= 0),
	CONSTRAINT "courses_display_check" CHECK (jsonb_typeof("catalog"."courses"."display") = 'object'),
	CONSTRAINT "courses_slug_check" CHECK (("catalog"."courses"."status" = 'discarded') = ("catalog"."courses"."slug" is null)),
	CONSTRAINT "courses_ready_check" CHECK ("catalog"."courses"."status" in ('draft', 'discarded') or num_nonnulls("catalog"."courses"."description", "catalog"."courses"."image_file_id", "catalog"."courses"."price_taka") = 3),
	CONSTRAINT "courses_published_check" CHECK (("catalog"."courses"."status" in ('published', 'archived')) = ("catalog"."courses"."first_published_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "catalog"."grade_drafts" (
	"grade_id" uuid PRIMARY KEY NOT NULL,
	"value" jsonb,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "grade_drafts_value_check" CHECK (jsonb_typeof("catalog"."grade_drafts"."value") = 'object')
);
--> statement-breakpoint
CREATE TABLE "catalog"."grades" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"slug" text NOT NULL,
	"name" "platform"."localized_text" NOT NULL,
	"description" "platform"."localized_text" NOT NULL,
	"icon_file_id" uuid,
	"icon_purpose" text GENERATED ALWAYS AS ('gradeIcon') STORED,
	"institution" text NOT NULL,
	"has_groups" boolean NOT NULL,
	"qb_class_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "grades_slug_key" UNIQUE("slug"),
	CONSTRAINT "grades_icon_file_id_key" UNIQUE("icon_file_id"),
	CONSTRAINT "grades_qb_class_id_key" UNIQUE("qb_class_id"),
	CONSTRAINT "grades_slug_check" CHECK ("catalog"."grades"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "grades_institution_check" CHECK ("catalog"."grades"."institution" in ('school', 'college'))
);
--> statement-breakpoint
ALTER TABLE "catalog"."course_drafts" ADD CONSTRAINT "course_drafts_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "catalog"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."course_faqs" ADD CONSTRAINT "course_faqs_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "catalog"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."course_features" ADD CONSTRAINT "course_features_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "catalog"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."course_mentors" ADD CONSTRAINT "course_mentors_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "catalog"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."course_slugs" ADD CONSTRAINT "course_slugs_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "catalog"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."course_teachers" ADD CONSTRAINT "course_teachers_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "catalog"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."courses" ADD CONSTRAINT "courses_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "catalog"."grades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."courses" ADD CONSTRAINT "courses_image_file_fk" FOREIGN KEY ("image_file_id","image_purpose") REFERENCES "platform"."files"("id","usable_as") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."grade_drafts" ADD CONSTRAINT "grade_drafts_grade_id_grades_id_fk" FOREIGN KEY ("grade_id") REFERENCES "catalog"."grades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog"."grades" ADD CONSTRAINT "grades_icon_file_fk" FOREIGN KEY ("icon_file_id","icon_purpose") REFERENCES "platform"."files"("id","usable_as") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "course_mentors_mentor_idx" ON "catalog"."course_mentors" USING btree ("mentor_id");--> statement-breakpoint
CREATE INDEX "course_slugs_course_idx" ON "catalog"."course_slugs" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "course_teachers_user_idx" ON "catalog"."course_teachers" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "courses_public_idx" ON "catalog"."courses" USING btree ("position","first_published_at" DESC NULLS FIRST) WHERE "catalog"."courses"."status" = 'published';--> statement-breakpoint
CREATE INDEX "courses_grade_idx" ON "catalog"."courses" USING btree ("grade_id");
--> statement-breakpoint
GRANT USAGE ON SCHEMA catalog TO ac_app;
--> statement-breakpoint
-- Checked at commit: a course and its address are made together.
ALTER TABLE catalog.courses ADD CONSTRAINT courses_slug_fk
  FOREIGN KEY (slug, id) REFERENCES catalog.course_slugs (slug, course_id)
  DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
CREATE FUNCTION catalog.guard_course() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.grade_id <> OLD.grade_id AND NOT (OLD.status = 'draft' AND NEW.status = 'draft') THEN
    RAISE 'Only a draft can change its class' USING ERRCODE = '23514', CONSTRAINT = 'courses_grade_locked';
  END IF;
  IF OLD.first_published_at IS NOT NULL AND NEW.first_published_at IS DISTINCT FROM OLD.first_published_at THEN
    RAISE 'The first publication stays' USING ERRCODE = '23514', CONSTRAINT = 'courses_first_published_locked';
  END IF;
  IF (OLD.status = 'discarded' AND NEW.status NOT IN ('discarded', 'draft'))
    OR (OLD.status = 'draft' AND NEW.status = 'archived') THEN
    RAISE 'Not an allowed change of status' USING ERRCODE = '23514', CONSTRAINT = 'courses_status_change';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER guard_course BEFORE UPDATE ON catalog.courses
  FOR EACH ROW EXECUTE FUNCTION catalog.guard_course();
--> statement-breakpoint
CREATE FUNCTION catalog.guard_course_slug() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM catalog.courses WHERE id = OLD.course_id AND first_published_at IS NOT NULL) THEN
    RAISE 'Links to this address exist' USING ERRCODE = '23514', CONSTRAINT = 'course_slugs_public_check';
  END IF;
  RETURN OLD;
END $$;
--> statement-breakpoint
CREATE TRIGGER guard_course_slug BEFORE DELETE ON catalog.course_slugs
  FOR EACH ROW EXECUTE FUNCTION catalog.guard_course_slug();
--> statement-breakpoint
REVOKE DELETE ON catalog.grades, catalog.courses, catalog.course_drafts,
  catalog.grade_drafts FROM ac_app;
--> statement-breakpoint
REVOKE UPDATE ON catalog.grades, catalog.course_slugs FROM ac_app;
--> statement-breakpoint
-- Everything except qb_class_id: courses already rely on it.
GRANT UPDATE (slug, name, description, icon_file_id, institution, has_groups, position, is_hidden, version)
  ON catalog.grades TO ac_app;
