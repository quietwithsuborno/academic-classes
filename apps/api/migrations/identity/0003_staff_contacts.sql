CREATE TABLE "identity"."staff_contacts" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"phone" text NOT NULL,
	"address" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_contacts_phone_check" CHECK ("identity"."staff_contacts"."phone" ~ '^01[3-9][0-9]{8}$'),
	CONSTRAINT "staff_contacts_address_check" CHECK (length("identity"."staff_contacts"."address") between 1 and 300)
);
--> statement-breakpoint
ALTER TABLE "identity"."staff_invitations" ADD COLUMN "phone" text;--> statement-breakpoint
ALTER TABLE "identity"."staff_invitations" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "identity"."staff_contacts" ADD CONSTRAINT "staff_contacts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."staff_invitations" ADD CONSTRAINT "staff_invitations_phone_check" CHECK ("identity"."staff_invitations"."phone" ~ '^01[3-9][0-9]{8}$');--> statement-breakpoint
ALTER TABLE "identity"."staff_invitations" ADD CONSTRAINT "staff_invitations_address_check" CHECK (length("identity"."staff_invitations"."address") between 1 and 300);