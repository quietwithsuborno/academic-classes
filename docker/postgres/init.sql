-- Runs once, when the local data volume is first created. Passwords are for local use only.
--
-- Two roles, so that Row-Level Security can work:
--   ac_owner  owns the tables and runs migrations.
--   ac_app    is used by the running app. It can read and write rows but cannot change tables,
--             and it can never bypass Row-Level Security.
CREATE ROLE ac_owner LOGIN PASSWORD 'local_owner' NOSUPERUSER NOBYPASSRLS;
CREATE ROLE ac_app LOGIN PASSWORD 'local_app' NOSUPERUSER NOBYPASSRLS;

CREATE DATABASE academic_classes OWNER ac_owner;
