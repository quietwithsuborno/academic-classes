CREATE TABLE "question_bank"."classes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" "platform"."localized_text" NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "classes_id_workspace_id_key" UNIQUE("id","workspace_id")
);
--> statement-breakpoint
ALTER TABLE "question_bank"."classes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "question_bank"."subjects" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" "platform"."localized_text" NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"class_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "question_bank"."subjects" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "question_bank"."workspaces" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "workspaces_name_check" CHECK (btrim("question_bank"."workspaces"."name") <> '')
);
--> statement-breakpoint
ALTER TABLE "question_bank"."workspaces" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "question_bank"."classes" ADD CONSTRAINT "classes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "question_bank"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_bank"."subjects" ADD CONSTRAINT "subjects_class_fk" FOREIGN KEY ("class_id","workspace_id") REFERENCES "question_bank"."classes"("id","workspace_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "classes_name_idx" ON "question_bank"."classes" USING btree ("workspace_id",("name" ->> 'bn')) WHERE "question_bank"."classes"."archived_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "subjects_name_idx" ON "question_bank"."subjects" USING btree ("class_id",("name" ->> 'bn')) WHERE "question_bank"."subjects"."archived_at" is null;--> statement-breakpoint
CREATE POLICY "own_workspace" ON "question_bank"."classes" AS PERMISSIVE FOR ALL TO public USING ("question_bank"."classes"."workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "own_workspace" ON "question_bank"."subjects" AS PERMISSIVE FOR ALL TO public USING ("question_bank"."subjects"."workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "own_workspace" ON "question_bank"."workspaces" AS PERMISSIVE FOR ALL TO public USING ("question_bank"."workspaces"."id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
REVOKE INSERT, UPDATE, DELETE ON question_bank.workspaces FROM ac_app;
--> statement-breakpoint
REVOKE UPDATE, DELETE ON question_bank.classes, question_bank.subjects FROM ac_app;
--> statement-breakpoint
-- A subject never moves to another class: courses rely on it.
GRANT UPDATE (name, position, archived_at) ON question_bank.classes, question_bank.subjects TO ac_app;
--> statement-breakpoint
-- The same id as academicClassesWorkspaceId in packages/contracts.
INSERT INTO question_bank.workspaces (id, name) VALUES ('019b4a00-0000-7000-8000-000000000001', 'Academic Classes');
