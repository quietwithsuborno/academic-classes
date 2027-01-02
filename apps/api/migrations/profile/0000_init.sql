CREATE SCHEMA "profile";
--> statement-breakpoint
CREATE TABLE "profile"."student_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"grade_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

--> statement-breakpoint
GRANT USAGE ON SCHEMA profile TO ac_app;
--> statement-breakpoint
REVOKE DELETE ON profile.student_profiles FROM ac_app;
