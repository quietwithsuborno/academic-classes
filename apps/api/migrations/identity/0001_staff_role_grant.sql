ALTER TABLE "identity"."users" ADD COLUMN "staff_role_grant" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- Goes up each time the staff role changes. A course assignment counts only for the same number.
CREATE FUNCTION identity.count_role_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.staff_role_grant := OLD.staff_role_grant + 1;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER count_role_change BEFORE UPDATE OF staff_role ON identity.users
  FOR EACH ROW WHEN (NEW.staff_role IS DISTINCT FROM OLD.staff_role)
  EXECUTE FUNCTION identity.count_role_change();
--> statement-breakpoint
-- What an assigned Teacher may do. It reaches only the courses that person is assigned to.
INSERT INTO "identity"."role_permissions" ("role", "permission") VALUES ('teacher', 'catalog.editOwnCourse');
