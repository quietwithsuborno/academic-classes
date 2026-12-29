CREATE SCHEMA notification;
GRANT USAGE ON SCHEMA notification TO ac_app;
CREATE TABLE notification.notifications (
  id         uuid PRIMARY KEY DEFAULT uuidv7(),
  user_id    uuid NOT NULL,
  kind       text NOT NULL CHECK (kind IN ('courseOpened', 'proofRejected', 'refundCompleted')),
  -- The attempt, refund or grant it is about: the same event may come twice.
  source_id  uuid NOT NULL,
  data       jsonb NOT NULL,             -- ids only; no phone, no Transaction ID
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at    timestamptz,
  CONSTRAINT notifications_source_key UNIQUE (kind, source_id)
);
CREATE INDEX notifications_user_idx ON notification.notifications (user_id, created_at DESC);
CREATE INDEX notifications_unread_idx ON notification.notifications (user_id) WHERE read_at IS NULL;
REVOKE ALL ON notification.notifications FROM ac_app;
GRANT SELECT, INSERT, UPDATE (read_at) ON notification.notifications TO ac_app;
