CREATE SCHEMA "site_content";
--> statement-breakpoint
CREATE TABLE "site_content"."banners" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"placement" text NOT NULL,
	"file_id" uuid NOT NULL,
	"purpose" text GENERATED ALWAYS AS ('banner') STORED,
	"course_id" uuid,
	"alt" text,
	"href" text,
	"position" integer DEFAULT 0 NOT NULL,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"ends_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "banners_file_id_key" UNIQUE("file_id"),
	CONSTRAINT "banners_placement_check" CHECK ("site_content"."banners"."placement" in ('home', 'courseList')),
	CONSTRAINT "banners_alt_check" CHECK (btrim("site_content"."banners"."alt") <> ''),
	CONSTRAINT "banners_href_check" CHECK ("site_content"."banners"."href" ~ '^(/([^/\\]|$)|https://)'),
	CONSTRAINT "banners_target_check" CHECK (case when "site_content"."banners"."course_id" is null then "site_content"."banners"."alt" is not null else num_nonnulls("site_content"."banners"."alt", "site_content"."banners"."href") = 0 end)
);
--> statement-breakpoint
CREATE TABLE "site_content"."drafts" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "drafts_key_check" CHECK ("site_content"."drafts"."key" in ('home', 'faqs', 'policies', 'contact', 'display')),
	CONSTRAINT "drafts_value_check" CHECK (jsonb_typeof("site_content"."drafts"."value") = 'object')
);
--> statement-breakpoint
CREATE TABLE "site_content"."faqs" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"question" "platform"."localized_text" NOT NULL,
	"answer" "platform"."localized_text" NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_content"."mentor_drafts" (
	"mentor_id" uuid PRIMARY KEY NOT NULL,
	"value" jsonb,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "mentor_drafts_value_check" CHECK (jsonb_typeof("site_content"."mentor_drafts"."value") = 'object')
);
--> statement-breakpoint
CREATE TABLE "site_content"."mentor_lines" (
	"mentor_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"position" integer NOT NULL,
	"text" "platform"."localized_text" NOT NULL,
	CONSTRAINT "mentor_lines_mentor_id_kind_position_pk" PRIMARY KEY("mentor_id","kind","position"),
	CONSTRAINT "mentor_lines_kind_check" CHECK ("site_content"."mentor_lines"."kind" in ('education', 'experience'))
);
--> statement-breakpoint
CREATE TABLE "site_content"."mentor_subjects" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"slug" text NOT NULL,
	"name" "platform"."localized_text" NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "mentor_subjects_slug_key" UNIQUE("slug"),
	CONSTRAINT "mentor_subjects_slug_check" CHECK ("site_content"."mentor_subjects"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "site_content"."mentors" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"slug" text NOT NULL,
	"teacher_user_id" uuid,
	"mentor_subject_id" uuid NOT NULL,
	"name" "platform"."localized_text" NOT NULL,
	"university" "platform"."localized_text" NOT NULL,
	"photo_file_id" uuid,
	"photo_purpose" text GENERATED ALWAYS AS ('mentorPhoto') STORED,
	"bio" "platform"."localized_text",
	"teaching_since" smallint,
	"intro_video_id" text,
	"facebook_url" text,
	"youtube_url" text,
	"position" integer DEFAULT 0 NOT NULL,
	"is_hidden" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "mentors_slug_key" UNIQUE("slug"),
	CONSTRAINT "mentors_teacher_user_id_key" UNIQUE("teacher_user_id"),
	CONSTRAINT "mentors_photo_file_id_key" UNIQUE("photo_file_id"),
	CONSTRAINT "mentors_slug_check" CHECK ("site_content"."mentors"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "mentors_teaching_since_check" CHECK ("site_content"."mentors"."teaching_since" between 1950 and 2100),
	CONSTRAINT "mentors_intro_video_id_check" CHECK ("site_content"."mentors"."intro_video_id" ~ '^[A-Za-z0-9_-]{11}$'),
	CONSTRAINT "mentors_facebook_url_check" CHECK ("site_content"."mentors"."facebook_url" ~ '^https://'),
	CONSTRAINT "mentors_youtube_url_check" CHECK ("site_content"."mentors"."youtube_url" ~ '^https://'),
	CONSTRAINT "mentors_photo_check" CHECK ("site_content"."mentors"."is_hidden" or "site_content"."mentors"."photo_file_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "site_content"."policies" (
	"key" text PRIMARY KEY NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"content" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "policies_key_check" CHECK ("site_content"."policies"."key" in ('privacy', 'refund', 'terms')),
	CONSTRAINT "policies_content_check" CHECK (jsonb_typeof("site_content"."policies"."content") = 'object')
);
--> statement-breakpoint
CREATE TABLE "site_content"."settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "settings_key_check" CHECK ("site_content"."settings"."key" in ('hero', 'contact', 'socialLinks', 'externalLinks', 'display')),
	CONSTRAINT "settings_value_check" CHECK (jsonb_typeof("site_content"."settings"."value") = 'object')
);
--> statement-breakpoint
ALTER TABLE "site_content"."banners" ADD CONSTRAINT "banners_file_fk" FOREIGN KEY ("file_id","purpose") REFERENCES "platform"."files"("id","usable_as") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_content"."mentor_drafts" ADD CONSTRAINT "mentor_drafts_mentor_id_mentors_id_fk" FOREIGN KEY ("mentor_id") REFERENCES "site_content"."mentors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_content"."mentor_lines" ADD CONSTRAINT "mentor_lines_mentor_id_mentors_id_fk" FOREIGN KEY ("mentor_id") REFERENCES "site_content"."mentors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_content"."mentors" ADD CONSTRAINT "mentors_mentor_subject_id_mentor_subjects_id_fk" FOREIGN KEY ("mentor_subject_id") REFERENCES "site_content"."mentor_subjects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_content"."mentors" ADD CONSTRAINT "mentors_photo_file_fk" FOREIGN KEY ("photo_file_id","photo_purpose") REFERENCES "platform"."files"("id","usable_as") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mentors_public_idx" ON "site_content"."mentors" USING btree ("position") WHERE not "site_content"."mentors"."is_hidden";
--> statement-breakpoint
GRANT USAGE ON SCHEMA site_content TO ac_app;
--> statement-breakpoint
REVOKE DELETE ON site_content.mentors, site_content.policies, site_content.mentor_drafts,
  site_content.drafts FROM ac_app;
