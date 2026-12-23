-- Written by hand after drizzle-kit: the DEFERRABLE keys and the grants at the end. Those keys are
-- checked at commit, so an order can be swapped and a class can change inside one transaction.
CREATE SCHEMA "learning";
--> statement-breakpoint
CREATE TABLE "learning"."chapters" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"course_subject_id" uuid NOT NULL,
	"title" "platform"."localized_text" NOT NULL,
	"position" integer,
	"removed_at" timestamp with time zone,
	"live" boolean GENERATED ALWAYS AS (case when removed_at is null then true end) STORED,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "chapters_id_live_key" UNIQUE("id","live"),
	CONSTRAINT "chapters_course_subject_id_position_key" UNIQUE("course_subject_id","position") DEFERRABLE INITIALLY DEFERRED,
	CONSTRAINT "chapters_removed_check" CHECK (("learning"."chapters"."removed_at" is null) = ("learning"."chapters"."position" is not null))
);
--> statement-breakpoint
CREATE TABLE "learning"."course_outlines" (
	"course_id" uuid PRIMARY KEY NOT NULL,
	"qb_class_id" uuid NOT NULL,
	"layout" smallint DEFAULT 1 NOT NULL,
	"schedule_starts_on" date,
	"schedule_time" time,
	"schedule_days" smallint,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "course_outlines_course_id_qb_class_id_key" UNIQUE("course_id","qb_class_id"),
	CONSTRAINT "course_outlines_layout_check" CHECK ("learning"."course_outlines"."layout" between 1 and 4),
	CONSTRAINT "course_outlines_schedule_days_check" CHECK ("learning"."course_outlines"."schedule_days" between 1 and 127),
	CONSTRAINT "course_outlines_schedule_check" CHECK (num_nonnulls("learning"."course_outlines"."schedule_starts_on", "learning"."course_outlines"."schedule_time", "learning"."course_outlines"."schedule_days") in (0, 3))
);
--> statement-breakpoint
CREATE TABLE "learning"."course_subjects" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"course_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"qb_class_id" uuid NOT NULL,
	"position" integer,
	"removed_at" timestamp with time zone,
	"live" boolean GENERATED ALWAYS AS (case when removed_at is null then true end) STORED,
	"live_class" uuid GENERATED ALWAYS AS (case when removed_at is null then qb_class_id end) STORED,
	CONSTRAINT "course_subjects_id_live_key" UNIQUE("id","live"),
	CONSTRAINT "course_subjects_course_id_position_key" UNIQUE("course_id","position") DEFERRABLE INITIALLY DEFERRED,
	CONSTRAINT "course_subjects_removed_check" CHECK (("learning"."course_subjects"."removed_at" is null) = ("learning"."course_subjects"."position" is not null))
);
--> statement-breakpoint
CREATE TABLE "learning"."lecture_parts" (
	"lecture_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"provider" text NOT NULL,
	"video_ref" text NOT NULL,
	"duration_seconds" integer,
	CONSTRAINT "lecture_parts_lecture_id_position_pk" PRIMARY KEY("lecture_id","position"),
	CONSTRAINT "lecture_parts_provider_check" CHECK ("learning"."lecture_parts"."provider" in ('youtube')),
	CONSTRAINT "lecture_parts_duration_seconds_check" CHECK ("learning"."lecture_parts"."duration_seconds" > 0),
	CONSTRAINT "lecture_parts_video_ref_check" CHECK ("learning"."lecture_parts"."provider" <> 'youtube' or "learning"."lecture_parts"."video_ref" ~ '^[A-Za-z0-9_-]{11}$')
);
--> statement-breakpoint
CREATE TABLE "learning"."lecture_topics" (
	"lecture_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"text" "platform"."localized_text" NOT NULL,
	CONSTRAINT "lecture_topics_lecture_id_position_pk" PRIMARY KEY("lecture_id","position")
);
--> statement-breakpoint
CREATE TABLE "learning"."lectures" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"chapter_id" uuid NOT NULL,
	"title" "platform"."localized_text" NOT NULL,
	"is_free" boolean DEFAULT false NOT NULL,
	"opens_at" timestamp with time zone,
	"opens_at_by_hand" boolean DEFAULT false NOT NULL,
	"position" integer,
	"removed_at" timestamp with time zone,
	"live" boolean GENERATED ALWAYS AS (case when removed_at is null then true end) STORED,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "lectures_chapter_id_position_key" UNIQUE("chapter_id","position") DEFERRABLE INITIALLY DEFERRED,
	CONSTRAINT "lectures_removed_check" CHECK (("learning"."lectures"."removed_at" is null) = ("learning"."lectures"."position" is not null)),
	CONSTRAINT "lectures_by_hand_check" CHECK (not "learning"."lectures"."opens_at_by_hand" or "learning"."lectures"."opens_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "learning"."outline_drafts" (
	"course_id" uuid PRIMARY KEY NOT NULL,
	"value" jsonb,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "outline_drafts_value_check" CHECK (jsonb_typeof("learning"."outline_drafts"."value") = 'object')
);
--> statement-breakpoint
ALTER TABLE "learning"."chapters" ADD CONSTRAINT "chapters_course_subject_id_course_subjects_id_fk" FOREIGN KEY ("course_subject_id") REFERENCES "learning"."course_subjects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning"."chapters" ADD CONSTRAINT "chapters_live_subject_fk" FOREIGN KEY ("course_subject_id","live") REFERENCES "learning"."course_subjects"("id","live") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning"."course_subjects" ADD CONSTRAINT "course_subjects_course_id_course_outlines_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "learning"."course_outlines"("course_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning"."course_subjects" ADD CONSTRAINT "course_subjects_same_class_fk" FOREIGN KEY ("course_id","live_class") REFERENCES "learning"."course_outlines"("course_id","qb_class_id") ON DELETE no action ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "learning"."lecture_parts" ADD CONSTRAINT "lecture_parts_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "learning"."lectures"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning"."lecture_topics" ADD CONSTRAINT "lecture_topics_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "learning"."lectures"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning"."lectures" ADD CONSTRAINT "lectures_chapter_id_chapters_id_fk" FOREIGN KEY ("chapter_id") REFERENCES "learning"."chapters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning"."lectures" ADD CONSTRAINT "lectures_live_chapter_fk" FOREIGN KEY ("chapter_id","live") REFERENCES "learning"."chapters"("id","live") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning"."outline_drafts" ADD CONSTRAINT "outline_drafts_course_id_course_outlines_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "learning"."course_outlines"("course_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "course_subjects_live_idx" ON "learning"."course_subjects" USING btree ("course_id","subject_id") WHERE "learning"."course_subjects"."removed_at" is null;--> statement-breakpoint
CREATE INDEX "course_subjects_subject_idx" ON "learning"."course_subjects" USING btree ("subject_id") WHERE "learning"."course_subjects"."removed_at" is null;
--> statement-breakpoint
GRANT USAGE ON SCHEMA learning TO ac_app;
--> statement-breakpoint
REVOKE DELETE ON learning.course_outlines, learning.course_subjects,
  learning.chapters, learning.lectures, learning.outline_drafts FROM ac_app;
