ALTER TABLE notification.notifications
  DROP CONSTRAINT notifications_kind_check,
  ADD CONSTRAINT notifications_kind_check
    CHECK (kind IN ('courseOpened', 'courseClosed', 'proofRejected', 'refundCompleted'));
