CREATE SCHEMA "identity";
--> statement-breakpoint
CREATE TABLE "identity"."devices" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" "bytea" NOT NULL,
	"kind" text NOT NULL,
	"os" text NOT NULL,
	"browser" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	"removed_reason" text,
	CONSTRAINT "devices_id_user_id_key" UNIQUE("id","user_id"),
	CONSTRAINT "devices_token_hash_check" CHECK (length("identity"."devices"."token_hash") = 32),
	CONSTRAINT "devices_kind_check" CHECK ("identity"."devices"."kind" in ('phone', 'laptop')),
	CONSTRAINT "devices_removed_reason_check" CHECK ("identity"."devices"."removed_reason" in ('replaced', 'admin')),
	CONSTRAINT "devices_removed_check" CHECK (("identity"."devices"."removed_at" is null) = ("identity"."devices"."removed_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "identity"."role_permissions" (
	"role" text NOT NULL,
	"permission" text NOT NULL,
	CONSTRAINT "role_permissions_role_permission_pk" PRIMARY KEY("role","permission"),
	CONSTRAINT "role_permissions_role_check" CHECK ("identity"."role_permissions"."role" in ('subAdmin', 'teacher', 'editor'))
);
--> statement-breakpoint
CREATE TABLE "identity"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"token_hash" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_reason" text,
	CONSTRAINT "sessions_token_hash_key" UNIQUE("token_hash"),
	CONSTRAINT "sessions_token_hash_check" CHECK (length("identity"."sessions"."token_hash") = 32),
	CONSTRAINT "sessions_revoked_reason_check" CHECK ("identity"."sessions"."revoked_reason" in ('logout', 'newLogin', 'deviceRemoved', 'roleChanged', 'suspended', 'identityChanged')),
	CONSTRAINT "sessions_revoked_check" CHECK (("identity"."sessions"."revoked_at" is null) = ("identity"."sessions"."revoked_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "identity"."settings" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"device_limit" integer DEFAULT 2 NOT NULL,
	"device_change_limit" integer DEFAULT 2 NOT NULL,
	"session_idle_days" integer DEFAULT 30 NOT NULL,
	"staff_session_idle_days" integer DEFAULT 7 NOT NULL,
	"invitation_days" integer DEFAULT 14 NOT NULL,
	CONSTRAINT "settings_one_row_check" CHECK ("identity"."settings"."id"),
	CONSTRAINT "settings_device_limit_check" CHECK ("identity"."settings"."device_limit" >= 1),
	CONSTRAINT "settings_device_change_limit_check" CHECK ("identity"."settings"."device_change_limit" >= 0),
	CONSTRAINT "settings_session_idle_days_check" CHECK ("identity"."settings"."session_idle_days" >= 1),
	CONSTRAINT "settings_staff_session_idle_days_check" CHECK ("identity"."settings"."staff_session_idle_days" >= 1),
	CONSTRAINT "settings_invitation_days_check" CHECK ("identity"."settings"."invitation_days" >= 1)
);
--> statement-breakpoint
CREATE TABLE "identity"."staff_invitations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"invited_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_by" uuid,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "staff_invitations_email_check" CHECK ("identity"."staff_invitations"."email" = lower("identity"."staff_invitations"."email")),
	CONSTRAINT "staff_invitations_role_check" CHECK ("identity"."staff_invitations"."role" in ('superAdmin', 'subAdmin', 'teacher', 'editor')),
	CONSTRAINT "staff_invitations_accepted_check" CHECK (("identity"."staff_invitations"."accepted_at" is null) = ("identity"."staff_invitations"."accepted_by" is null)),
	CONSTRAINT "staff_invitations_one_end_check" CHECK ("identity"."staff_invitations"."accepted_at" is null or "identity"."staff_invitations"."cancelled_at" is null)
);
--> statement-breakpoint
CREATE TABLE "identity"."user_identities" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"subject" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean NOT NULL,
	"name" text NOT NULL,
	"picture_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_login_at" timestamp with time zone DEFAULT now() NOT NULL,
	"retired_at" timestamp with time zone,
	CONSTRAINT "user_identities_provider_subject_key" UNIQUE("provider","subject"),
	CONSTRAINT "user_identities_provider_check" CHECK ("identity"."user_identities"."provider" in ('google')),
	CONSTRAINT "user_identities_subject_check" CHECK (length("identity"."user_identities"."subject") between 1 and 255)
);
--> statement-breakpoint
CREATE TABLE "identity"."user_permissions" (
	"user_id" uuid NOT NULL,
	"permission" text NOT NULL,
	"allowed" boolean NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_permissions_user_id_permission_pk" PRIMARY KEY("user_id","permission")
);
--> statement-breakpoint
CREATE TABLE "identity"."users" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"staff_role" text,
	"device_changes_used" integer DEFAULT 0 NOT NULL,
	"device_changes_extra" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_status_check" CHECK ("identity"."users"."status" in ('active', 'suspended')),
	CONSTRAINT "users_staff_role_check" CHECK ("identity"."users"."staff_role" in ('superAdmin', 'subAdmin', 'teacher', 'editor')),
	CONSTRAINT "users_device_changes_used_check" CHECK ("identity"."users"."device_changes_used" >= 0),
	CONSTRAINT "users_device_changes_extra_check" CHECK ("identity"."users"."device_changes_extra" >= 0)
);
--> statement-breakpoint
ALTER TABLE "identity"."devices" ADD CONSTRAINT "devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."sessions" ADD CONSTRAINT "sessions_device_fk" FOREIGN KEY ("device_id","user_id") REFERENCES "identity"."devices"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."staff_invitations" ADD CONSTRAINT "staff_invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."staff_invitations" ADD CONSTRAINT "staff_invitations_accepted_by_users_id_fk" FOREIGN KEY ("accepted_by") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."user_identities" ADD CONSTRAINT "user_identities_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."user_permissions" ADD CONSTRAINT "user_permissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "devices_registered_idx" ON "identity"."devices" USING btree ("user_id","token_hash") WHERE "identity"."devices"."removed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_one_per_device_idx" ON "identity"."sessions" USING btree ("device_id") WHERE "identity"."sessions"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "identity"."sessions" USING btree ("user_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE UNIQUE INDEX "staff_invitations_open_idx" ON "identity"."staff_invitations" USING btree ("email") WHERE "identity"."staff_invitations"."accepted_at" is null and "identity"."staff_invitations"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "user_identities_one_current_idx" ON "identity"."user_identities" USING btree ("user_id","provider") WHERE "identity"."user_identities"."retired_at" is null;--> statement-breakpoint
CREATE INDEX "user_identities_email_idx" ON "identity"."user_identities" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "users_staff_role_idx" ON "identity"."users" USING btree ("staff_role") WHERE "identity"."users"."staff_role" is not null;--> statement-breakpoint
GRANT USAGE ON SCHEMA "identity" TO ac_app;
--> statement-breakpoint
-- The base migration lets the app role change every new table. Take back what it never needs.
-- Accounts, devices and logins are closed, not deleted.
REVOKE DELETE ON "identity"."users", "identity"."user_identities", "identity"."devices", "identity"."sessions", "identity"."staff_invitations" FROM ac_app;
--> statement-breakpoint
REVOKE INSERT, DELETE ON "identity"."settings" FROM ac_app;
--> statement-breakpoint
INSERT INTO "identity"."settings" DEFAULT VALUES;
--> statement-breakpoint
-- Teachers and Sub Admins start with nothing. A Super Admin switches on what each person needs.
INSERT INTO "identity"."role_permissions" ("role", "permission") VALUES
	('editor', 'qb.addQuestion'),
	('editor', 'qb.aiImport'),
	('editor', 'qb.reports');
