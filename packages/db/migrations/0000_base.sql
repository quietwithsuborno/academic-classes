-- Tables created later by the owner role are readable and writable by the app role.
-- The app still needs USAGE on each module's schema, granted in the migration that creates it.
ALTER DEFAULT PRIVILEGES GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ac_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES GRANT USAGE, SELECT ON SEQUENCES TO ac_app;
