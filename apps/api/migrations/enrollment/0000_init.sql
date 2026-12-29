CREATE SCHEMA enrollment;
GRANT USAGE ON SCHEMA enrollment TO ac_app;

CREATE TABLE enrollment.enrollments (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  student_id uuid NOT NULL,
  course_id  uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, course_id)
);
CREATE INDEX enrollments_course_idx ON enrollment.enrollments (course_id);
CREATE TABLE enrollment.grants (
  id                uuid PRIMARY KEY DEFAULT uuidv7(),
  enrollment_id     uuid NOT NULL REFERENCES enrollment.enrollments,
  source            text NOT NULL CHECK (source IN ('purchase', 'free', 'restored')),
  order_item_id     uuid CONSTRAINT grants_order_item_key UNIQUE,      -- also after it is revoked
  restores_grant_id uuid CONSTRAINT grants_restores_key UNIQUE REFERENCES enrollment.grants,
  -- false: the removal came before the enrollment did. Holds the key, gives nothing.
  was_active        boolean NOT NULL DEFAULT true,
  starts_at         timestamptz NOT NULL DEFAULT now(),
  -- A copy of what was promised.
  ends_on           date,
  after_end         text CHECK (after_end IN ('always', 'untilDate', 'none')),
  visible_until     date,
  -- Last day of access, Dhaka date. Empty: for ever.
  last_day          date GENERATED ALWAYS AS (CASE after_end WHEN 'none' THEN ends_on WHEN 'untilDate' THEN visible_until END) STORED,
  granted_by        uuid,
  revoked_at        timestamptz,
  revoke_reason     text,
  CONSTRAINT grants_origin_check CHECK ((source = 'purchase') = (order_item_id IS NOT NULL) AND (source = 'restored') = (restores_grant_id IS NOT NULL)
    AND (source = 'restored') = (granted_by IS NOT NULL)),
  CONSTRAINT grants_revoked_check CHECK ((revoked_at IS NULL) = (revoke_reason IS NULL) AND (was_active OR (source = 'purchase' AND revoked_at IS NOT NULL))),
  CONSTRAINT grants_terms_check CHECK ((ends_on IS NULL) = (after_end IS NULL)
    AND (after_end IS NOT DISTINCT FROM 'untilDate') = (visible_until IS NOT NULL) AND (visible_until IS NULL OR visible_until >= ends_on))
);
CREATE INDEX grants_enrollment_idx ON enrollment.grants (enrollment_id);
CREATE UNIQUE INDEX grants_free_key ON enrollment.grants (enrollment_id) WHERE source = 'free';

CREATE FUNCTION enrollment.guard_grant() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.revoked_at IS NOT NULL THEN RAISE 'A revoked grant stays revoked' USING ERRCODE = '23514', CONSTRAINT = 'grants_revoke_once'; END IF;
  ELSIF NEW.source = 'restored' AND NOT EXISTS (SELECT FROM enrollment.grants g WHERE g.id = NEW.restores_grant_id
      AND g.enrollment_id = NEW.enrollment_id AND g.revoked_at IS NOT NULL AND g.was_active) THEN
    RAISE 'Only a grant that was real and is revoked' USING ERRCODE = '23514', CONSTRAINT = 'grants_restore_check';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard BEFORE INSERT OR UPDATE ON enrollment.grants FOR EACH ROW EXECUTE FUNCTION enrollment.guard_grant();
ALTER TABLE enrollment.grants ENABLE ALWAYS TRIGGER guard;

CREATE TABLE enrollment.outbox (
  id          uuid PRIMARY KEY DEFAULT uuidv7(),
  type        text NOT NULL CHECK (type IN ('CourseAccessGranted')),
  version     smallint NOT NULL DEFAULT 1,
  subject_id  uuid NOT NULL,
  payload     jsonb NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  -- Only these change.
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'quarantined', 'closed')),
  tries       smallint NOT NULL DEFAULT 0,
  next_try_at timestamptz NOT NULL DEFAULT now(),
  last_error  text,
  done_at     timestamptz,
  CONSTRAINT outbox_done_check CHECK ((status IN ('delivered', 'closed')) = (done_at IS NOT NULL))
);
CREATE INDEX outbox_due_idx ON enrollment.outbox (next_try_at) WHERE status = 'pending';
REVOKE UPDATE, DELETE ON ALL TABLES IN SCHEMA enrollment FROM ac_app;
GRANT UPDATE (revoked_at, revoke_reason) ON enrollment.grants TO ac_app;
GRANT UPDATE (status, tries, next_try_at, last_error, done_at) ON enrollment.outbox TO ac_app;
