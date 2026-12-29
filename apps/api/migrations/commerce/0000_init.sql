CREATE SCHEMA commerce;
GRANT USAGE ON SCHEMA commerce TO ac_app;

-- ===== 1. What was asked, by whom =====
-- The key the browser made before the click. One transaction does one operation.
CREATE TABLE commerce.operations (
  id          uuid PRIMARY KEY,
  kind        text NOT NULL,
  actor_id    uuid,                       -- empty: the Worker
  fingerprint text NOT NULL,              -- same key with other data: 409
  reason      text,
  at          timestamptz NOT NULL DEFAULT now(),
  tx          xid8 NOT NULL DEFAULT pg_current_xact_id(),
  UNIQUE (tx, at)
);
CREATE TABLE commerce.operation_locks (operation_id uuid PRIMARY KEY REFERENCES commerce.operations);

CREATE TABLE commerce.settings (
  id                 boolean PRIMARY KEY DEFAULT true CHECK (id),
  price_days         smallint NOT NULL DEFAULT 3  CHECK (price_days > 0),
  proof_extra_days   smallint NOT NULL DEFAULT 7  CHECK (proof_extra_days >= 0),
  resubmit_days      smallint NOT NULL DEFAULT 3  CHECK (resubmit_days > 0),
  late_claim_days    smallint NOT NULL DEFAULT 90 CHECK (late_claim_days >= 0),
  open_order_limit   smallint NOT NULL DEFAULT 5  CHECK (open_order_limit > 0),
  sending_minutes    smallint NOT NULL DEFAULT 30 CHECK (sending_minutes > 0),
  version            integer NOT NULL DEFAULT 1
);
INSERT INTO commerce.settings DEFAULT VALUES;

-- ===== 2. Our own numbers =====
CREATE TABLE commerce.channel_versions (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  provider     text NOT NULL CHECK (provider IN ('bkash', 'nagad', 'rocket')),
  number       text NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('sendMoney', 'payment')),
  operation_id uuid NOT NULL REFERENCES commerce.operations,
  UNIQUE (id, provider)
);
CREATE TABLE commerce.channel_status (
  channel_version_id uuid PRIMARY KEY REFERENCES commerce.channel_versions,
  status             text NOT NULL CHECK (status IN ('active', 'watched', 'closed')),
  watched_until      timestamptz,
  version            integer NOT NULL DEFAULT 1
);

-- ===== 3. Cart and order =====
CREATE TABLE commerce.cart_items (
  student_id uuid NOT NULL,
  course_id  uuid NOT NULL,
  added_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, course_id)
);
CREATE TABLE commerce.orders (
  id                 uuid PRIMARY KEY DEFAULT uuidv7(),
  no                 bigint GENERATED ALWAYS AS IDENTITY (START WITH 1001) UNIQUE,   -- people read it as AC-1001; may skip numbers
  student_id         uuid NOT NULL,
  price_ends_at      timestamptz NOT NULL,
  proof_ends_at      timestamptz NOT NULL,
  late_claim_ends_at timestamptz NOT NULL,
  resubmit_days      smallint NOT NULL CHECK (resubmit_days > 0),
  replaces_order_id  uuid UNIQUE REFERENCES commerce.orders,
  operation_id       uuid NOT NULL REFERENCES commerce.operations,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_times_check CHECK (price_ends_at <= proof_ends_at AND proof_ends_at <= late_claim_ends_at)
);
CREATE INDEX orders_student_idx ON commerce.orders (student_id, created_at DESC);
CREATE TABLE commerce.order_items (
  id            uuid PRIMARY KEY DEFAULT uuidv7(),
  order_id      uuid NOT NULL REFERENCES commerce.orders,
  course_id     uuid NOT NULL,
  price_taka    integer NOT NULL CHECK (price_taka > 0),
  -- What the course promised when the order was made.
  ends_on       date,
  after_end     text CHECK (after_end IN ('always', 'untilDate', 'none')),
  visible_until date,
  UNIQUE (order_id, course_id),
  CONSTRAINT order_items_terms_check CHECK ((ends_on IS NULL) = (after_end IS NULL)
    AND (after_end IS NOT DISTINCT FROM 'untilDate') = (visible_until IS NOT NULL)
    AND (visible_until IS NULL OR visible_until >= ends_on))
);
CREATE INDEX order_items_course_idx ON commerce.order_items (course_id);
CREATE TABLE commerce.order_instructions (
  order_id           uuid NOT NULL REFERENCES commerce.orders,
  channel_version_id uuid NOT NULL REFERENCES commerce.channel_versions,
  shown_at           timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (order_id, channel_version_id)
);

-- ===== 4. The student's claim =====
CREATE TABLE commerce.payment_attempts (
  id                 uuid PRIMARY KEY DEFAULT uuidv7(),
  order_id           uuid NOT NULL REFERENCES commerce.orders,
  channel_version_id uuid REFERENCES commerce.channel_versions,
  claimed_txn        text CHECK (btrim(claimed_txn) <> ''),
  has_contact        boolean NOT NULL DEFAULT false,   -- the number itself is in attempt_contacts
  operation_id       uuid NOT NULL REFERENCES commerce.operations,
  at                 timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_attempts_proof_check CHECK (claimed_txn IS NOT NULL OR has_contact)
);
-- Personal data. The only table here with rows that may be deleted.
CREATE TABLE commerce.attempt_contacts (
  attempt_id   uuid PRIMARY KEY REFERENCES commerce.payment_attempts,
  sender_phone text NOT NULL
);
CREATE TABLE commerce.attempt_decisions (
  attempt_id   uuid PRIMARY KEY REFERENCES commerce.payment_attempts,
  verdict      text NOT NULL CHECK (verdict IN ('confirmed', 'rejected')),
  reject_code  text CHECK (reject_code IN ('notFound', 'underpaid', 'alreadyOwned', 'other')),
  operation_id uuid NOT NULL REFERENCES commerce.operations,
  at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT attempt_decisions_code_check CHECK ((verdict = 'rejected') = (reject_code IS NOT NULL))
);

-- ===== 5. A second person =====
CREATE TABLE commerce.approval_rules (
  action        text PRIMARY KEY,
  second_person boolean NOT NULL,
  from_taka     integer CHECK (from_taka > 0)      -- empty: every amount
);
INSERT INTO commerce.approval_rules (action, second_person) VALUES
  ('transfer.failed', true), ('transfer.disproved', true), ('transfer.foundSent', true),
  ('transfer.external', true), ('return.record', true), ('return.cancel', true),
  ('refund.ownReceipt', true), ('refund.afterFailed', true),
  ('receipt.distinct', true), ('receipt.distinctFix', true), ('correction.own', true), ('correction.other', false);
CREATE TABLE commerce.proposals (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  action       text NOT NULL REFERENCES commerce.approval_rules,
  target_id    uuid NOT NULL,
  amount_taka  integer CHECK (amount_taka > 0),
  txn_key      text,
  evidence_ref text NOT NULL CHECK (btrim(evidence_ref) <> ''),
  operation_id uuid NOT NULL REFERENCES commerce.operations
);
CREATE TABLE commerce.proposal_decisions (
  proposal_id  uuid PRIMARY KEY REFERENCES commerce.proposals,
  verdict      text NOT NULL CHECK (verdict IN ('approved', 'declined')),
  alone_reason text CHECK (btrim(alone_reason) <> ''),   -- filled: the "did it alone" mark
  operation_id uuid NOT NULL REFERENCES commerce.operations
);

-- ===== 6. Money that came =====
CREATE TABLE commerce.receipts (
  id                 uuid PRIMARY KEY DEFAULT uuidv7(),
  order_id           uuid REFERENCES commerce.orders,
  attempt_id         uuid REFERENCES commerce.payment_attempts,
  provider           text NOT NULL,
  channel_version_id uuid NOT NULL,
  amount_taka        integer NOT NULL CHECK (amount_taka > 0),
  txn_raw            text NOT NULL,
  txn_key            text NOT NULL CONSTRAINT receipts_key_check CHECK (txn_key <> '' AND txn_key = upper(txn_key) AND txn_key !~ '[\s-]'),
  key_version        smallint NOT NULL,
  distinct_no        smallint NOT NULL DEFAULT 0 CHECK (distinct_no >= 0),
  proposal_id        uuid UNIQUE REFERENCES commerce.proposals,
  provider_time      timestamptz NOT NULL,
  seen_in            text NOT NULL CHECK (seen_in IN ('providerApp', 'statement')),
  replaces_receipt_id uuid REFERENCES commerce.receipts,
  operation_id       uuid NOT NULL REFERENCES commerce.operations,
  FOREIGN KEY (channel_version_id, provider) REFERENCES commerce.channel_versions (id, provider)
);
CREATE INDEX receipts_order_idx ON commerce.receipts (order_id);
CREATE INDEX receipts_attempt_idx ON commerce.receipts (attempt_id);
CREATE INDEX receipts_key_idx ON commerce.receipts (provider, txn_key);
CREATE TABLE commerce.receipt_id_corrections (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  seq          bigint GENERATED ALWAYS AS IDENTITY,      -- the last one is the ID
  receipt_id   uuid NOT NULL REFERENCES commerce.receipts,
  txn_raw      text NOT NULL,
  txn_key      text NOT NULL CHECK (txn_key <> '' AND txn_key = upper(txn_key) AND txn_key !~ '[\s-]'),
  key_version  smallint NOT NULL,
  distinct_no  smallint NOT NULL DEFAULT 0 CHECK (distinct_no >= 0),
  statement_amount_taka integer NOT NULL,
  evidence_ref text NOT NULL CHECK (btrim(evidence_ref) <> ''),
  proposal_id  uuid UNIQUE REFERENCES commerce.proposals,
  operation_id uuid NOT NULL REFERENCES commerce.operations
);
CREATE TABLE commerce.allocations (
  id            uuid PRIMARY KEY DEFAULT uuidv7(),
  receipt_id    uuid NOT NULL REFERENCES commerce.receipts,
  order_item_id uuid NOT NULL REFERENCES commerce.order_items,
  amount_taka   integer NOT NULL CHECK (amount_taka > 0),
  operation_id  uuid NOT NULL REFERENCES commerce.operations,
  UNIQUE (id, receipt_id)
);
CREATE INDEX allocations_receipt_idx ON commerce.allocations (receipt_id);
CREATE INDEX allocations_item_idx ON commerce.allocations (order_item_id);

-- ===== 7. What we wrote was wrong =====
CREATE TABLE commerce.corrections (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  receipt_id   uuid NOT NULL REFERENCES commerce.receipts,
  kind         text NOT NULL CHECK (kind IN ('neverCame', 'moved', 'miswritten')),
  evidence_ref text NOT NULL CHECK (btrim(evidence_ref) <> ''),
  proposal_id  uuid UNIQUE REFERENCES commerce.proposals,
  operation_id uuid NOT NULL REFERENCES commerce.operations,
  UNIQUE (id, receipt_id)
);
CREATE TABLE commerce.reversals (
  allocation_id uuid PRIMARY KEY,
  receipt_id    uuid NOT NULL,
  correction_id uuid NOT NULL,
  UNIQUE (allocation_id, receipt_id),
  FOREIGN KEY (allocation_id, receipt_id) REFERENCES commerce.allocations (id, receipt_id),
  FOREIGN KEY (correction_id, receipt_id) REFERENCES commerce.corrections (id, receipt_id)
);
CREATE TABLE commerce.voids (
  receipt_id    uuid PRIMARY KEY,
  correction_id uuid NOT NULL,
  FOREIGN KEY (correction_id, receipt_id) REFERENCES commerce.corrections (id, receipt_id)
);
CREATE TABLE commerce.investigations (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  receipt_id   uuid NOT NULL REFERENCES commerce.receipts,
  operation_id uuid NOT NULL REFERENCES commerce.operations
);
CREATE INDEX investigations_receipt_idx ON commerce.investigations (receipt_id);
-- No row: still open, also when the proof cannot be found.
CREATE TABLE commerce.investigation_results (
  investigation_id   uuid PRIMARY KEY REFERENCES commerce.investigations,
  seq                bigint GENERATED ALWAYS AS IDENTITY,     -- the last one counts
  verdict            text NOT NULL CHECK (verdict IN ('fine', 'idWrong', 'neverCame', 'amountWrong')),
  proven_amount_taka integer CHECK (proven_amount_taka > 0),
  evidence_ref       text NOT NULL CHECK (btrim(evidence_ref) <> ''),
  operation_id       uuid NOT NULL REFERENCES commerce.operations,
  CONSTRAINT investigation_results_amount_check CHECK ((verdict = 'amountWrong') = (proven_amount_taka IS NOT NULL))
);

-- ===== 8. Money that goes back =====
CREATE TABLE commerce.refunds (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  receipt_id   uuid NOT NULL REFERENCES commerce.receipts,
  settles_transfer_id uuid,                              -- decided for money that had already left outside the app
  operation_id uuid NOT NULL REFERENCES commerce.operations,
  UNIQUE (id, receipt_id)
);
CREATE INDEX refunds_receipt_idx ON commerce.refunds (receipt_id);
CREATE TABLE commerce.refund_lines (
  refund_id     uuid NOT NULL,
  line_no       smallint NOT NULL CHECK (line_no > 0),
  receipt_id    uuid NOT NULL,
  allocation_id uuid,                                    -- empty: from money not on any course
  reversal_id   uuid,                                    -- why it is not on a course, when a reversal of this receipt did it
  amount_taka   integer NOT NULL CHECK (amount_taka > 0),
  access_after  text NOT NULL CHECK (access_after IN ('keep', 'remove')),
  operation_id  uuid NOT NULL REFERENCES commerce.operations,
  PRIMARY KEY (refund_id, line_no),
  FOREIGN KEY (refund_id, receipt_id) REFERENCES commerce.refunds (id, receipt_id),
  FOREIGN KEY (allocation_id, receipt_id) REFERENCES commerce.allocations (id, receipt_id),
  FOREIGN KEY (reversal_id, receipt_id) REFERENCES commerce.reversals (allocation_id, receipt_id),
  CONSTRAINT refund_lines_source_check CHECK (allocation_id IS NULL OR reversal_id IS NULL),
  CONSTRAINT refund_lines_access_check CHECK (access_after = 'keep' OR allocation_id IS NOT NULL)
);
CREATE TABLE commerce.refund_contacts (
  refund_id uuid PRIMARY KEY REFERENCES commerce.refunds,
  to_phone  text NOT NULL
);
CREATE TABLE commerce.refund_decisions (
  refund_id    uuid PRIMARY KEY REFERENCES commerce.refunds,
  verdict      text NOT NULL CHECK (verdict IN ('approved', 'declined')),
  alone_reason text CHECK (btrim(alone_reason) <> ''),
  operation_id uuid NOT NULL REFERENCES commerce.operations
);
CREATE TABLE commerce.refund_withdrawals (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  refund_id    uuid NOT NULL REFERENCES commerce.refunds,
  amount_taka  integer NOT NULL CHECK (amount_taka > 0),
  operation_id uuid NOT NULL REFERENCES commerce.operations
);
CREATE TABLE commerce.transfers (
  id                 uuid PRIMARY KEY DEFAULT uuidv7(),
  receipt_id         uuid NOT NULL REFERENCES commerce.receipts,
  refund_id          uuid,                               -- empty: it left outside, and nobody had decided a refund
  origin             text NOT NULL CHECK (origin IN ('app', 'external')),
  provider           text NOT NULL,
  channel_version_id uuid NOT NULL,
  amount_taka        integer NOT NULL CHECK (amount_taka > 0),
  sent_by            text,                               -- external only: a name, maybe not a user
  sent_by_user_id    uuid,                               -- when it was one of the staff
  operation_id       uuid NOT NULL REFERENCES commerce.operations,
  FOREIGN KEY (channel_version_id, provider) REFERENCES commerce.channel_versions (id, provider),
  UNIQUE (id, receipt_id),
  FOREIGN KEY (refund_id, receipt_id) REFERENCES commerce.refunds (id, receipt_id),
  CONSTRAINT transfers_refund_check CHECK (origin = 'external' OR refund_id IS NOT NULL),
  CONSTRAINT transfers_sent_by_check CHECK ((origin = 'external') = (sent_by IS NOT NULL) AND (sent_by_user_id IS NULL OR origin = 'external'))
);
CREATE INDEX transfers_refund_idx ON commerce.transfers (refund_id);
CREATE INDEX transfers_receipt_idx ON commerce.transfers (receipt_id);
ALTER TABLE commerce.refunds ADD FOREIGN KEY (settles_transfer_id, receipt_id) REFERENCES commerce.transfers (id, receipt_id);
CREATE INDEX refunds_settles_idx ON commerce.refunds (settles_transfer_id);
CREATE TABLE commerce.transfer_results (
  id            uuid PRIMARY KEY DEFAULT uuidv7(),
  seq           bigint GENERATED ALWAYS AS IDENTITY,     -- the last one is the state; a clock cannot say which is last
  transfer_id   uuid NOT NULL REFERENCES commerce.transfers,
  kind          text NOT NULL CHECK (kind IN ('unknown', 'completed', 'failed', 'disproved', 'foundSent')),
  amount_taka   integer CHECK (amount_taka > 0),         -- what really left, maybe not what was asked
  txn_raw       text,
  txn_key       text CHECK (txn_key <> '' AND txn_key = upper(txn_key) AND txn_key !~ '[\s-]'),
  key_version   smallint,
  provider_time timestamptz,
  evidence_kind text,
  evidence_ref  text CHECK (btrim(evidence_ref) <> ''),
  proposal_id   uuid UNIQUE REFERENCES commerce.proposals,
  operation_id  uuid NOT NULL REFERENCES commerce.operations,
  CONSTRAINT transfer_results_sent_check CHECK (num_nonnulls(amount_taka, txn_raw, txn_key, key_version, provider_time)
    = CASE WHEN kind IN ('completed', 'foundSent') THEN 5 ELSE 0 END),
  CONSTRAINT transfer_results_evidence_check CHECK (CASE kind
    WHEN 'unknown' THEN evidence_kind IS NULL
    WHEN 'failed' THEN coalesce(evidence_kind IN ('providerRejected', 'fullStatement', 'providerSupport'), false)
    WHEN 'disproved' THEN coalesce(evidence_kind IN ('providerReversed', 'fullStatement', 'providerSupport'), false)
    ELSE coalesce(evidence_kind IN ('providerRecord', 'fullStatement', 'providerSupport'), false) END
    AND (evidence_kind IS NULL) = (evidence_ref IS NULL))
);
CREATE INDEX transfer_results_transfer_idx ON commerce.transfer_results (transfer_id);
CREATE TABLE commerce.transfer_returns (
  id                 uuid PRIMARY KEY DEFAULT uuidv7(),
  transfer_id        uuid NOT NULL REFERENCES commerce.transfers,
  provider           text NOT NULL,
  channel_version_id uuid NOT NULL,                      -- the number it came back to
  amount_taka        integer NOT NULL CHECK (amount_taka > 0),
  txn_raw            text NOT NULL,
  txn_key            text NOT NULL CHECK (txn_key <> '' AND txn_key = upper(txn_key) AND txn_key !~ '[\s-]'),
  key_version        smallint NOT NULL,
  distinct_no        smallint NOT NULL DEFAULT 0 CHECK (distinct_no >= 0),
  provider_time      timestamptz NOT NULL,
  evidence_ref       text NOT NULL CHECK (btrim(evidence_ref) <> ''),
  proposal_id        uuid UNIQUE REFERENCES commerce.proposals,
  operation_id       uuid NOT NULL REFERENCES commerce.operations,
  FOREIGN KEY (channel_version_id, provider) REFERENCES commerce.channel_versions (id, provider)
);
CREATE INDEX transfer_returns_transfer_idx ON commerce.transfer_returns (transfer_id);
CREATE TABLE commerce.return_cancels (
  return_id    uuid PRIMARY KEY REFERENCES commerce.transfer_returns,
  evidence_ref text NOT NULL CHECK (btrim(evidence_ref) <> ''),
  proposal_id  uuid UNIQUE REFERENCES commerce.proposals,
  operation_id uuid NOT NULL REFERENCES commerce.operations
);

-- ===== 9. Checking against the provider, by hand =====
CREATE TABLE commerce.statement_checks (
  id                 uuid PRIMARY KEY DEFAULT uuidv7(),
  channel_version_id uuid NOT NULL REFERENCES commerce.channel_versions,
  from_time          timestamptz NOT NULL,
  to_time            timestamptz NOT NULL,
  operation_id       uuid NOT NULL REFERENCES commerce.operations,
  CONSTRAINT statement_checks_time_check CHECK (from_time < to_time)
);
CREATE TABLE commerce.mismatches (
  id                 uuid PRIMARY KEY DEFAULT uuidv7(),
  channel_version_id uuid NOT NULL REFERENCES commerce.channel_versions,
  direction          text NOT NULL CHECK (direction IN ('in', 'out')),
  txn_raw            text,
  amount             numeric(12, 2) NOT NULL CHECK (amount > 0),   -- as the provider shows it, poisha too
  provider_time      timestamptz,
  note               text NOT NULL,
  operation_id       uuid NOT NULL REFERENCES commerce.operations
);
CREATE TABLE commerce.mismatch_resolutions (
  mismatch_id  uuid PRIMARY KEY REFERENCES commerce.mismatches,
  outcome      text NOT NULL CHECK (outcome IN ('recorded', 'explained')),
  note         text NOT NULL,
  operation_id uuid NOT NULL REFERENCES commerce.operations
);

-- ===== 10. Copies. Only the functions below write them. =====
CREATE TABLE commerce.order_state (
  order_id   uuid PRIMARY KEY REFERENCES commerce.orders,
  status     text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'settled', 'reversed')),  -- expired is a question of time
  settled_at timestamptz,
  lock_tx    xid8,
  lock_at    timestamptz
);
CREATE TABLE commerce.item_state (
  order_item_id  uuid PRIMARY KEY REFERENCES commerce.order_items,
  order_id       uuid NOT NULL REFERENCES commerce.orders,
  price_taka     integer NOT NULL,
  allocated_taka integer NOT NULL DEFAULT 0,
  CONSTRAINT item_limit CHECK (allocated_taka BETWEEN 0 AND price_taka)
);
CREATE INDEX item_state_order_idx ON commerce.item_state (order_id);
CREATE TABLE commerce.attempt_state (
  attempt_id uuid PRIMARY KEY REFERENCES commerce.payment_attempts,
  order_id   uuid NOT NULL REFERENCES commerce.orders,
  status     text NOT NULL DEFAULT 'awaiting' CHECK (status IN ('awaiting', 'confirmed', 'rejected')),
  is_late    boolean NOT NULL
);
CREATE UNIQUE INDEX one_awaiting ON commerce.attempt_state (order_id) WHERE status = 'awaiting';
CREATE INDEX attempt_state_order_idx ON commerce.attempt_state (order_id);
CREATE TABLE commerce.receipt_state (
  receipt_id    uuid PRIMARY KEY REFERENCES commerce.receipts,
  p integer NOT NULL, u integer NOT NULL, f integer NOT NULL DEFAULT 0, h integer NOT NULL DEFAULT 0, r integer NOT NULL DEFAULT 0,
  x             integer NOT NULL DEFAULT 0 CHECK (x >= 0),  -- out without a decision; not a part of p
  sends         integer NOT NULL DEFAULT 0,
  voided        boolean NOT NULL DEFAULT false,
  never_came    boolean NOT NULL DEFAULT false,
  investigating boolean NOT NULL DEFAULT false,
  proven_taka   integer,
  lock_tx       xid8,
  lock_at       timestamptz,
  CONSTRAINT receipt_limit CHECK (least(u, f, h, r) >= 0 AND u + f + h + r = p),
  CONSTRAINT receipt_void CHECK (NOT voided OR (f = 0 AND h = 0 AND sends = 0)),
  CONSTRAINT receipt_never_came CHECK (NOT never_came OR f = 0)
);
CREATE TABLE commerce.allocation_state (
  allocation_id uuid PRIMARY KEY REFERENCES commerce.allocations,
  receipt_id    uuid NOT NULL REFERENCES commerce.receipts,
  a integer NOT NULL, v integer NOT NULL, h integer NOT NULL, r integer NOT NULL,
  reversed      boolean NOT NULL,
  CONSTRAINT allocation_limit CHECK (least(v, h, r) >= 0 AND v + h + r <= a AND (reversed OR v = 0))
);
CREATE TABLE commerce.refund_state (
  refund_id  uuid PRIMARY KEY REFERENCES commerce.refunds,
  receipt_id uuid NOT NULL REFERENCES commerce.receipts,
  status     text NOT NULL CHECK (status IN ('requested', 'declined', 'approved', 'inTransfer', 'completed', 'cancelled')),
  o integer NOT NULL, i integer NOT NULL, h integer NOT NULL, r integer NOT NULL, x integer NOT NULL,
  CONSTRAINT refund_limit CHECK (least(o, i, h, r, x) >= 0 AND o - i = r + x)
);
CREATE TABLE commerce.refund_line_state (
  refund_id uuid NOT NULL, line_no smallint NOT NULL,
  h integer NOT NULL, r integer NOT NULL,
  PRIMARY KEY (refund_id, line_no),
  FOREIGN KEY (refund_id, line_no) REFERENCES commerce.refund_lines,
  CONSTRAINT refund_line_limit CHECK (least(h, r) >= 0)
);
CREATE TABLE commerce.transfer_state (
  transfer_id uuid PRIMARY KEY REFERENCES commerce.transfers,
  receipt_id  uuid NOT NULL REFERENCES commerce.receipts,
  status      text NOT NULL CHECK (status IN ('recording', 'sending', 'unknown', 'completed', 'failed', 'disproved')),
  sent_taka   integer NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX one_running ON commerce.transfer_state (receipt_id) WHERE status IN ('sending', 'unknown');
CREATE TABLE commerce.incoming_ids (
  provider    text NOT NULL, txn_key text NOT NULL, distinct_no smallint NOT NULL,
  receipt_id  uuid UNIQUE REFERENCES commerce.receipts,
  return_id   uuid UNIQUE REFERENCES commerce.transfer_returns,
  CONSTRAINT incoming_id_once PRIMARY KEY (provider, txn_key, distinct_no),
  CONSTRAINT incoming_ids_owner_check CHECK (num_nonnulls(receipt_id, return_id) = 1)
);
CREATE TABLE commerce.outgoing_ids (
  provider    text NOT NULL, txn_key text NOT NULL,
  transfer_id uuid NOT NULL UNIQUE REFERENCES commerce.transfers,
  CONSTRAINT outgoing_id_once PRIMARY KEY (provider, txn_key)
);

-- ===== 11. Outbox (ADR-011) =====
-- Every event has one consumer, so its delivery is kept on the event itself. A second consumer would need a table.
CREATE TABLE commerce.outbox (
  id          uuid PRIMARY KEY DEFAULT uuidv7(),
  type        text NOT NULL CHECK (type IN ('PaymentConfirmed', 'ItemAccessRevocationRequested', 'PaymentProofRejected', 'RefundCompleted')),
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
CREATE INDEX outbox_subject_idx ON commerce.outbox (subject_id);
CREATE INDEX outbox_due_idx ON commerce.outbox (next_try_at) WHERE status = 'pending';
CREATE INDEX outbox_stuck_idx ON commerce.outbox (id) WHERE status = 'quarantined';

-- ===== 12. Locks =====
CREATE FUNCTION commerce.fail(name text, message text, code text DEFAULT '23514') RETURNS void LANGUAGE plpgsql AS $$
BEGIN RAISE '%', message USING ERRCODE = code, CONSTRAINT = name; END $$;

-- Every order and receipt of the operation, once, in one call. The mark can only be ours while we hold the row.
CREATE FUNCTION commerce.lock_rows(op uuid, order_ids uuid[], receipt_ids uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE n integer; done integer;
BEGIN
  IF NOT EXISTS (SELECT FROM commerce.operations WHERE id = op AND tx = pg_current_xact_id() AND at = now()) THEN
    PERFORM commerce.fail('operation_missing', 'Write the operation first', '55000');
  END IF;
  INSERT INTO commerce.operation_locks VALUES (op) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN PERFORM commerce.fail('lock_once', 'Lock everything in one call', '55000'); END IF;
  PERFORM FROM commerce.order_state WHERE order_id = ANY (order_ids) ORDER BY order_id FOR NO KEY UPDATE;
  PERFORM FROM commerce.receipt_state WHERE receipt_id = ANY (receipt_ids) ORDER BY receipt_id FOR NO KEY UPDATE;
  -- After the locks: until then another operation can still put this money on an order.
  IF EXISTS (SELECT FROM commerce.operations o JOIN commerce.orders b ON b.student_id = o.actor_id WHERE o.id = op AND b.id IN (
      SELECT r.order_id FROM commerce.receipts r WHERE r.id = ANY (receipt_ids)
      UNION SELECT i.order_id FROM commerce.allocations a JOIN commerce.order_items i ON i.id = a.order_item_id WHERE a.receipt_id = ANY (receipt_ids))) THEN
    PERFORM commerce.fail('own_order', 'Nobody works on the money of their own order');
  END IF;
  UPDATE commerce.order_state SET lock_tx = pg_current_xact_id(), lock_at = now() WHERE order_id = ANY (order_ids);
  GET DIAGNOSTICS n = ROW_COUNT;
  UPDATE commerce.receipt_state SET lock_tx = pg_current_xact_id(), lock_at = now() WHERE receipt_id = ANY (receipt_ids);
  GET DIAGNOSTICS done = ROW_COUNT;
  IF n + done <> (SELECT count(DISTINCT x) FROM unnest(order_ids) x) + (SELECT count(DISTINCT x) FROM unnest(receipt_ids) x) THEN
    PERFORM commerce.fail('lock_unknown_row', 'No such order or receipt', '55000');
  END IF;
END $$;
CREATE FUNCTION commerce.need_order(id uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM commerce.order_state s WHERE s.order_id = id AND s.lock_tx = pg_current_xact_id() AND s.lock_at = now()) THEN
    PERFORM commerce.fail('order_not_locked', 'Lock the order first', '55000');
  END IF;
END $$;
CREATE FUNCTION commerce.need_receipt(id uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM commerce.receipt_state s WHERE s.receipt_id = id AND s.lock_tx = pg_current_xact_id() AND s.lock_at = now()) THEN
    PERFORM commerce.fail('receipt_not_locked', 'Lock the receipt first', '55000');
  END IF;
END $$;
CREATE FUNCTION commerce.need_own_operation(op uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE o commerce.operations;
BEGIN
  SELECT * INTO o FROM commerce.operations WHERE id = op;
  IF o.tx IS DISTINCT FROM pg_current_xact_id() OR o.at <> now() THEN
    PERFORM commerce.fail('operation_missing', 'The operation is not of this transaction', '55000');
  END IF;
  RETURN o.actor_id;
END $$;

-- ===== 13. Rules that need more than one row =====
CREATE FUNCTION commerce.order_deadline(id uuid) RETURNS timestamptz LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT greatest(o.proof_ends_at, (SELECT max(d.at) + make_interval(days => o.resubmit_days)
    FROM commerce.attempt_state s JOIN commerce.attempt_decisions d USING (attempt_id)
    WHERE s.order_id = o.id AND s.status = 'rejected' AND NOT s.is_late))
  FROM commerce.orders o WHERE o.id = order_deadline.id $$;
CREATE FUNCTION commerce.order_expired(id uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT s.status = 'open' AND now() > commerce.order_deadline(s.order_id) AND NOT EXISTS (SELECT FROM commerce.attempt_state a
    WHERE a.order_id = s.order_id AND a.status IN ('awaiting', 'confirmed') AND NOT a.is_late)
  FROM commerce.order_state s WHERE s.order_id = order_expired.id $$;

-- Is a second person needed, and did one agree to exactly this? Who sent the money does not count as the second,
-- and the buyer can neither ask nor agree.
CREATE FUNCTION commerce.need_approval(act text, proposal uuid, target uuid, amount integer, key text, rid uuid, sender uuid DEFAULT NULL) RETURNS void LANGUAGE plpgsql AS $$
DECLARE rule commerce.approval_rules; p commerce.proposals;
BEGIN
  SELECT * INTO rule FROM commerce.approval_rules WHERE action = act;
  IF rule IS NULL THEN PERFORM commerce.fail('approval_rule_missing', 'No rule for ' || act, '55000'); END IF;
  IF proposal IS NULL AND (NOT rule.second_person OR amount < rule.from_taka) THEN RETURN; END IF;
  SELECT * INTO p FROM commerce.proposals WHERE id = proposal;
  IF p IS NULL OR (p.action, p.target_id, p.amount_taka, p.txn_key) IS DISTINCT FROM (act, target, amount, key)
     OR NOT EXISTS (SELECT FROM commerce.proposal_decisions d JOIN commerce.operations o ON o.id = d.operation_id
       WHERE d.proposal_id = p.id AND d.verdict = 'approved' AND (d.alone_reason IS NOT NULL OR o.actor_id IS DISTINCT FROM sender)) THEN
    PERFORM commerce.fail('approval_missing', 'No one agreed to exactly this');
  END IF;
  IF EXISTS (SELECT FROM commerce.operations o JOIN commerce.orders b ON b.student_id = o.actor_id
      WHERE (o.id = p.operation_id OR o.id = (SELECT operation_id FROM commerce.proposal_decisions WHERE proposal_id = p.id)) AND b.id IN (
        SELECT x.order_id FROM commerce.receipts x WHERE x.id = rid
        UNION SELECT i.order_id FROM commerce.allocations a JOIN commerce.order_items i ON i.id = a.order_item_id WHERE a.receipt_id = rid)) THEN
    PERFORM commerce.fail('own_order', 'Nobody agrees about the money of their own order');
  END IF;
END $$;
CREATE FUNCTION commerce.check_proposal_decision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE me uuid := commerce.need_own_operation(NEW.operation_id); him uuid;
BEGIN
  SELECT o.actor_id INTO him FROM commerce.proposals p JOIN commerce.operations o ON o.id = p.operation_id WHERE p.id = NEW.proposal_id;
  IF NEW.verdict = 'approved' AND (me IS NULL OR (me = him) <> (NEW.alone_reason IS NOT NULL)) THEN
    PERFORM commerce.fail('second_person', 'Another person must agree, or say why alone');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_row BEFORE INSERT ON commerce.proposal_decisions FOR EACH ROW EXECUTE FUNCTION commerce.check_proposal_decision();

CREATE FUNCTION commerce.not_own_order(op uuid, id uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF commerce.need_own_operation(op) = (SELECT student_id FROM commerce.orders o WHERE o.id = not_own_order.id) THEN
    PERFORM commerce.fail('own_order', 'Nobody decides on an order of their own');
  END IF;
END $$;
CREATE FUNCTION commerce.can_spend(id uuid) RETURNS commerce.receipt_state LANGUAGE plpgsql AS $$
DECLARE s commerce.receipt_state;
BEGIN
  SELECT * INTO s FROM commerce.receipt_state WHERE receipt_id = id;
  IF s.voided OR s.never_came OR s.investigating THEN PERFORM commerce.fail('receipt_blocked', 'This receipt cannot be used now'); END IF;
  RETURN s;
END $$;
CREATE FUNCTION commerce.take_incoming(prov text, key text, dist smallint, receipt uuid, ret uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(prov || ':' || key, 0));
  IF receipt IS NOT NULL AND EXISTS (SELECT FROM commerce.outgoing_ids WHERE provider = prov AND txn_key = key) THEN
    PERFORM commerce.fail('own_transfer_id', 'We sent this ourselves', '23505');
  END IF;
  INSERT INTO commerce.incoming_ids VALUES (prov, key, dist, receipt, ret);
END $$;

-- ===== 14. The only place that counts =====
CREATE FUNCTION commerce.recount(rid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM commerce.need_receipt(rid);
  -- A transfer counts for its own refund, or for the approved refund that was decided for it later.
  WITH mine AS (
    SELECT coalesce(t.refund_id, (SELECT f.id FROM commerce.refunds f JOIN commerce.refund_decisions d ON d.refund_id = f.id
        WHERE f.settles_transfer_id = t.id AND d.verdict = 'approved')) AS refund_id, s.status, s.sent_taka,
      (SELECT coalesce(sum(b.amount_taka), 0) FROM commerce.transfer_returns b WHERE b.transfer_id = t.id
        AND NOT EXISTS (SELECT FROM commerce.return_cancels c WHERE c.return_id = b.id)) AS back
    FROM commerce.transfers t JOIN commerce.transfer_state s ON s.transfer_id = t.id WHERE t.receipt_id = rid
  ), sums AS (
    SELECT f.id, d.verdict,
      (SELECT coalesce(sum(l.amount_taka), 0) FROM commerce.refund_lines l WHERE l.refund_id = f.id)
        - (SELECT coalesce(sum(w.amount_taka), 0) FROM commerce.refund_withdrawals w WHERE w.refund_id = f.id) AS decided,
      (SELECT coalesce(sum(m.sent_taka), 0) FROM mine m WHERE m.refund_id = f.id) AS o,
      (SELECT coalesce(sum(m.back), 0) FROM mine m WHERE m.refund_id = f.id) AS i,
      EXISTS (SELECT FROM mine m WHERE m.refund_id = f.id AND m.status IN ('sending', 'unknown')) AS running
    FROM commerce.refunds f LEFT JOIN commerce.refund_decisions d ON d.refund_id = f.id WHERE f.receipt_id = rid
  ), split AS (
    SELECT *, CASE WHEN verdict = 'declined' THEN 0 ELSE decided END AS due,
      CASE WHEN verdict = 'approved' THEN least(o - i, decided) ELSE 0 END AS paid FROM sums
  )
  INSERT INTO commerce.refund_state (refund_id, receipt_id, status, o, i, h, r, x)
  SELECT id, rid, CASE WHEN verdict IS NULL THEN 'requested'
      WHEN verdict = 'declined' THEN 'declined' WHEN running THEN 'inTransfer' WHEN due > paid THEN 'approved'
      WHEN paid > 0 THEN 'completed' ELSE 'cancelled' END, o, i, due - paid, paid, o - i - paid FROM split
  ON CONFLICT (refund_id) DO UPDATE SET status = excluded.status, o = excluded.o, i = excluded.i, h = excluded.h, r = excluded.r,
    x = excluded.x;

  -- A payment fills the first line first, so what comes back or is withdrawn leaves the last line first.
  WITH line AS (
    SELECT l.refund_id, l.line_no, l.amount_taka a, s.h + s.r AS due, s.r AS paid,
      sum(l.amount_taka) OVER (PARTITION BY l.refund_id ORDER BY l.line_no) - l.amount_taka AS before
    FROM commerce.refund_lines l JOIN commerce.refund_state s ON s.refund_id = l.refund_id WHERE l.receipt_id = rid
  ), cut AS (SELECT *, greatest(least(due - before, a), 0) AS d, greatest(least(paid - before, a), 0) AS r FROM line)
  INSERT INTO commerce.refund_line_state SELECT refund_id, line_no, d - r, r FROM cut
  ON CONFLICT (refund_id, line_no) DO UPDATE SET h = excluded.h, r = excluded.r;

  WITH part AS (
    SELECT a.id, a.amount_taka a, v.allocation_id IS NOT NULL AS reversed, coalesce(sum(s.h), 0) h, coalesce(sum(s.r), 0) r
    FROM commerce.allocations a LEFT JOIN commerce.reversals v ON v.allocation_id = a.id
      LEFT JOIN commerce.refund_lines l ON l.allocation_id = a.id LEFT JOIN commerce.refund_line_state s USING (refund_id, line_no)
    WHERE a.receipt_id = rid GROUP BY a.id, v.allocation_id
  )
  INSERT INTO commerce.allocation_state SELECT id, rid, a, CASE WHEN reversed THEN a - h - r ELSE 0 END, h, r, reversed FROM part
  ON CONFLICT (allocation_id) DO UPDATE SET v = excluded.v, h = excluded.h, r = excluded.r, reversed = excluded.reversed;

  UPDATE commerce.receipt_state t SET f = n.f, h = n.h, r = n.r, u = t.p - n.f - n.h - n.r, x = n.net - n.r, sends = n.sends, voided = n.voided,
    investigating = n.investigating, never_came = n.verdict IS NOT DISTINCT FROM 'neverCame', proven_taka = n.proven
  FROM (SELECT (SELECT coalesce(sum(a - v - h - r), 0) FROM commerce.allocation_state WHERE receipt_id = rid) AS f,
      (SELECT coalesce(sum(h), 0) FROM commerce.refund_state WHERE receipt_id = rid) AS h,
      (SELECT coalesce(sum(r), 0) FROM commerce.refund_state WHERE receipt_id = rid) AS r,
      (SELECT coalesce(sum(sent_taka), 0) FROM commerce.transfer_state WHERE receipt_id = rid)
        - (SELECT coalesce(sum(b.amount_taka), 0) FROM commerce.transfer_returns b JOIN commerce.transfers t ON t.id = b.transfer_id
          WHERE t.receipt_id = rid AND NOT EXISTS (SELECT FROM commerce.return_cancels c WHERE c.return_id = b.id)) AS net,
      (SELECT count(*) FROM commerce.transfer_state WHERE receipt_id = rid) AS sends,
      EXISTS (SELECT FROM commerce.voids WHERE receipt_id = rid) AS voided,
      EXISTS (SELECT FROM commerce.investigations q WHERE q.receipt_id = rid
        AND NOT EXISTS (SELECT FROM commerce.investigation_results z WHERE z.investigation_id = q.id)) AS investigating,
      (SELECT z.verdict FROM commerce.investigations q JOIN commerce.investigation_results z ON z.investigation_id = q.id
        WHERE q.receipt_id = rid ORDER BY z.seq DESC LIMIT 1) AS verdict,
      (SELECT z.proven_amount_taka FROM commerce.investigations q JOIN commerce.investigation_results z ON z.investigation_id = q.id
        WHERE q.receipt_id = rid ORDER BY z.seq DESC LIMIT 1) AS proven) n
  WHERE t.receipt_id = rid;

  UPDATE commerce.item_state t SET allocated_taka = n.sum FROM (
    SELECT i.order_item_id, (SELECT coalesce(sum(a.amount_taka), 0) FROM commerce.allocations a WHERE a.order_item_id = i.order_item_id
      AND NOT EXISTS (SELECT FROM commerce.reversals v WHERE v.allocation_id = a.id)) AS sum
    FROM commerce.item_state i WHERE i.order_item_id IN (SELECT order_item_id FROM commerce.allocations WHERE receipt_id = rid)) n
  WHERE t.order_item_id = n.order_item_id AND t.allocated_taka <> n.sum;
END $$;

-- ===== 15. Before and after each new row =====
CREATE FUNCTION commerce.on_order() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM commerce.need_own_operation(NEW.operation_id);
  IF NEW.replaces_order_id IS NOT NULL THEN
    PERFORM commerce.need_order(NEW.replaces_order_id);
    IF (SELECT student_id FROM commerce.orders WHERE id = NEW.replaces_order_id) <> NEW.student_id
       OR NOT ((SELECT status FROM commerce.order_state WHERE order_id = NEW.replaces_order_id) = 'reversed' OR commerce.order_expired(NEW.replaces_order_id)) THEN
      PERFORM commerce.fail('order_not_replaceable', 'Only an expired or reversed order of the same student');
    END IF;
  END IF;
  INSERT INTO commerce.order_state VALUES (NEW.id, 'open', NULL, pg_current_xact_id(), now());
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.orders FOR EACH ROW EXECUTE FUNCTION commerce.on_order();

CREATE FUNCTION commerce.on_order_item() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM commerce.need_order(NEW.order_id);
  IF (SELECT o.tx FROM commerce.orders r JOIN commerce.operations o ON o.id = r.operation_id WHERE r.id = NEW.order_id) <> pg_current_xact_id() THEN
    PERFORM commerce.fail('order_closed', 'An order never gets another course');
  END IF;
  INSERT INTO commerce.item_state VALUES (NEW.id, NEW.order_id, NEW.price_taka);
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.order_items FOR EACH ROW EXECUTE FUNCTION commerce.on_order_item();

CREATE FUNCTION commerce.on_attempt() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM commerce.need_own_operation(NEW.operation_id);
  PERFORM commerce.need_order(NEW.order_id);
  IF NEW.at <> now() THEN PERFORM commerce.fail('server_clock', 'The time is the server''s', '55000'); END IF;
  IF (SELECT status FROM commerce.order_state WHERE order_id = NEW.order_id) <> 'open'
     OR now() > (SELECT greatest(late_claim_ends_at, commerce.order_deadline(id)) FROM commerce.orders WHERE id = NEW.order_id) THEN
    PERFORM commerce.fail('order_closed', 'This order takes no more proof');
  END IF;
  INSERT INTO commerce.attempt_state VALUES (NEW.id, NEW.order_id, 'awaiting', now() > commerce.order_deadline(NEW.order_id));
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.payment_attempts FOR EACH ROW EXECUTE FUNCTION commerce.on_attempt();

CREATE FUNCTION commerce.on_attempt_decision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE oid uuid;
BEGIN
  SELECT order_id INTO oid FROM commerce.payment_attempts WHERE id = NEW.attempt_id;
  PERFORM commerce.need_order(oid);
  PERFORM commerce.not_own_order(NEW.operation_id, oid);
  IF NEW.at <> now() THEN PERFORM commerce.fail('server_clock', 'The time is the server''s', '55000'); END IF;
  UPDATE commerce.attempt_state SET status = NEW.verdict WHERE attempt_id = NEW.attempt_id;
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.attempt_decisions FOR EACH ROW EXECUTE FUNCTION commerce.on_attempt_decision();

CREATE FUNCTION commerce.on_receipt() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM commerce.need_own_operation(NEW.operation_id);
  IF NEW.order_id IS NOT NULL THEN
    PERFORM commerce.need_order(NEW.order_id);
    PERFORM commerce.not_own_order(NEW.operation_id, NEW.order_id);
  END IF;
  IF NEW.attempt_id IS NOT NULL AND NEW.order_id IS DISTINCT FROM (SELECT order_id FROM commerce.payment_attempts WHERE id = NEW.attempt_id) THEN
    PERFORM commerce.fail('receipt_attempt', 'The attempt is of another order');
  END IF;
  IF NEW.distinct_no > 0 THEN PERFORM commerce.need_approval('receipt.distinct', NEW.proposal_id, NEW.channel_version_id, NEW.amount_taka, NEW.txn_key, NEW.id); END IF;
  PERFORM commerce.take_incoming(NEW.provider, NEW.txn_key, NEW.distinct_no, NEW.id, NULL);
  INSERT INTO commerce.receipt_state (receipt_id, p, u, lock_tx, lock_at) VALUES (NEW.id, NEW.amount_taka, NEW.amount_taka, pg_current_xact_id(), now());
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.receipts FOR EACH ROW EXECUTE FUNCTION commerce.on_receipt();

CREATE FUNCTION commerce.on_id_correction() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE r commerce.receipts;
BEGIN
  PERFORM commerce.need_own_operation(NEW.operation_id);
  PERFORM commerce.need_receipt(NEW.receipt_id);
  SELECT * INTO r FROM commerce.receipts WHERE id = NEW.receipt_id;
  IF NEW.statement_amount_taka <> r.amount_taka THEN PERFORM commerce.fail('id_correction_amount', 'The statement shows another amount'); END IF;
  IF NEW.distinct_no > 0 THEN PERFORM commerce.need_approval('receipt.distinctFix', NEW.proposal_id, r.id, r.amount_taka, NEW.txn_key, r.id); END IF;
  IF (SELECT voided FROM commerce.receipt_state WHERE receipt_id = r.id) THEN PERFORM commerce.fail('receipt_blocked', 'This receipt holds no ID'); END IF;
  -- After "never came" it holds none: the new one is only written, and taken when a later result says the money did come.
  IF NOT (SELECT never_came FROM commerce.receipt_state WHERE receipt_id = r.id) THEN
    DELETE FROM commerce.incoming_ids WHERE receipt_id = r.id;
    PERFORM commerce.take_incoming(r.provider, NEW.txn_key, NEW.distinct_no, r.id, NULL);
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.receipt_id_corrections FOR EACH ROW EXECUTE FUNCTION commerce.on_id_correction();

CREATE FUNCTION commerce.on_allocation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE oid uuid; s commerce.receipt_state;
BEGIN
  SELECT order_id INTO oid FROM commerce.order_items WHERE id = NEW.order_item_id;
  PERFORM commerce.need_order(oid);
  PERFORM commerce.need_receipt(NEW.receipt_id);
  PERFORM commerce.not_own_order(NEW.operation_id, oid);
  s := commerce.can_spend(NEW.receipt_id);
  IF s.proven_taka IS NOT NULL THEN PERFORM commerce.fail('receipt_blocked', 'The amount was wrong: only a refund'); END IF;
  IF (SELECT status FROM commerce.order_state WHERE order_id = oid) = 'reversed' OR commerce.order_expired(oid) THEN
    PERFORM commerce.fail('order_closed', 'Use a replacement order');
  END IF;
  PERFORM commerce.recount(NEW.receipt_id);
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.allocations FOR EACH ROW EXECUTE FUNCTION commerce.on_allocation();

CREATE FUNCTION commerce.on_correction() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE me uuid := commerce.need_own_operation(NEW.operation_id);
BEGIN
  PERFORM commerce.need_receipt(NEW.receipt_id);
  PERFORM commerce.need_approval(CASE WHEN me = (SELECT o.actor_id FROM commerce.receipts r JOIN commerce.operations o ON o.id = r.operation_id
    WHERE r.id = NEW.receipt_id) THEN 'correction.own' ELSE 'correction.other' END, NEW.proposal_id, NEW.receipt_id, NULL, NULL, NEW.receipt_id);
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.corrections FOR EACH ROW EXECUTE FUNCTION commerce.on_correction();

CREATE FUNCTION commerce.on_reversal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE op uuid; oid uuid;
BEGIN
  SELECT operation_id INTO op FROM commerce.corrections WHERE id = NEW.correction_id;
  SELECT i.order_id INTO oid FROM commerce.allocations a JOIN commerce.order_items i ON i.id = a.order_item_id WHERE a.id = NEW.allocation_id;
  PERFORM commerce.need_receipt(NEW.receipt_id);
  PERFORM commerce.need_order(oid);
  PERFORM commerce.not_own_order(op, oid);
  PERFORM commerce.recount(NEW.receipt_id);
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.reversals FOR EACH ROW EXECUTE FUNCTION commerce.on_reversal();

CREATE FUNCTION commerce.on_void() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM commerce.need_receipt(NEW.receipt_id);
  PERFORM commerce.need_own_operation((SELECT operation_id FROM commerce.corrections WHERE id = NEW.correction_id));
  PERFORM commerce.recount(NEW.receipt_id);
  DELETE FROM commerce.incoming_ids WHERE receipt_id = NEW.receipt_id;
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.voids FOR EACH ROW EXECUTE FUNCTION commerce.on_void();

CREATE FUNCTION commerce.on_investigation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM commerce.need_own_operation(NEW.operation_id);
  PERFORM commerce.need_receipt(NEW.receipt_id);
  IF (SELECT investigating OR voided FROM commerce.receipt_state WHERE receipt_id = NEW.receipt_id) THEN
    PERFORM commerce.fail('investigation_open', 'Already open, or nothing left to look at', '23505');
  END IF;
  PERFORM commerce.recount(NEW.receipt_id);
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.investigations FOR EACH ROW EXECUTE FUNCTION commerce.on_investigation();

CREATE FUNCTION commerce.on_investigation_result() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE rid uuid; was_gone boolean; r record;
BEGIN
  SELECT receipt_id INTO rid FROM commerce.investigations WHERE id = NEW.investigation_id;
  PERFORM commerce.need_own_operation(NEW.operation_id);
  PERFORM commerce.need_receipt(rid);
  SELECT never_came INTO was_gone FROM commerce.receipt_state WHERE receipt_id = rid;
  PERFORM commerce.recount(rid);
  IF NEW.verdict = 'neverCame' THEN
    DELETE FROM commerce.incoming_ids WHERE receipt_id = rid;
  ELSIF was_gone THEN
    -- It did come after all: the receipt counts again, so it holds its ID again. Refused if another receipt has it by now.
    SELECT p.provider, coalesce(c.txn_key, p.txn_key) AS key, coalesce(c.distinct_no, p.distinct_no) AS dist INTO r FROM commerce.receipts p
      LEFT JOIN LATERAL (SELECT * FROM commerce.receipt_id_corrections x WHERE x.receipt_id = p.id ORDER BY x.seq DESC LIMIT 1) c ON true WHERE p.id = rid;
    PERFORM commerce.take_incoming(r.provider, r.key, r.dist, rid, NULL);
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.investigation_results FOR EACH ROW EXECUTE FUNCTION commerce.on_investigation_result();

CREATE FUNCTION commerce.on_refund() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM commerce.need_own_operation(NEW.operation_id);
  PERFORM commerce.need_receipt(NEW.receipt_id);
  PERFORM commerce.can_spend(NEW.receipt_id);
  -- For money already gone: once, and only money that no refund has.
  IF NEW.settles_transfer_id IS NOT NULL AND (NOT EXISTS (SELECT FROM commerce.transfers t JOIN commerce.transfer_state s ON s.transfer_id = t.id
        WHERE t.id = NEW.settles_transfer_id AND t.refund_id IS NULL AND s.status = 'completed')
      OR EXISTS (SELECT FROM commerce.refunds f JOIN commerce.refund_state s ON s.refund_id = f.id
        WHERE f.settles_transfer_id = NEW.settles_transfer_id AND f.id <> NEW.id AND s.status <> 'declined')) THEN
    PERFORM commerce.fail('refund_settles', 'That transfer is not free to be settled');
  END IF;
  PERFORM commerce.recount(NEW.receipt_id);
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.refunds FOR EACH ROW EXECUTE FUNCTION commerce.on_refund();

CREATE FUNCTION commerce.on_refund_line() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE s commerce.receipt_state; f commerce.refunds; oid uuid;
BEGIN
  PERFORM commerce.need_own_operation(NEW.operation_id);
  PERFORM commerce.need_receipt(NEW.receipt_id);
  s := commerce.can_spend(NEW.receipt_id);
  SELECT * INTO f FROM commerce.refunds WHERE id = NEW.refund_id;
  -- All lines come with the request.
  IF f.operation_id <> NEW.operation_id OR EXISTS (SELECT FROM commerce.refund_decisions WHERE refund_id = f.id) THEN
    PERFORM commerce.fail('refund_closed', 'This refund takes no more lines');
  END IF;
  IF NEW.allocation_id IS NOT NULL THEN
    SELECT i.order_id INTO oid FROM commerce.allocations a JOIN commerce.order_items i ON i.id = a.order_item_id WHERE a.id = NEW.allocation_id;
    PERFORM commerce.need_order(oid);
    PERFORM commerce.not_own_order(NEW.operation_id, oid);
    IF EXISTS (SELECT FROM commerce.reversals WHERE allocation_id = NEW.allocation_id) THEN
      PERFORM commerce.fail('refund_source', 'That money is not on the course any more');
    END IF;
  END IF;
  PERFORM commerce.recount(NEW.receipt_id);
  IF (SELECT h + r > proven_taka FROM commerce.receipt_state WHERE receipt_id = NEW.receipt_id) THEN
    PERFORM commerce.fail('proven_limit', 'More than what is proven to have come');
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.refund_lines FOR EACH ROW EXECUTE FUNCTION commerce.on_refund_line();

CREATE FUNCTION commerce.on_refund_decision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE me uuid := commerce.need_own_operation(NEW.operation_id); f commerce.refunds; mine boolean; writer uuid; second boolean; total integer;
BEGIN
  IF me IS NULL THEN PERFORM commerce.fail('person_needed', 'A person decides on a refund'); END IF;
  SELECT * INTO f FROM commerce.refunds WHERE id = NEW.refund_id;
  PERFORM commerce.need_receipt(f.receipt_id);
  SELECT bool_or(o.actor_id = me), sum(l.amount_taka) INTO mine, total FROM commerce.refund_lines l JOIN commerce.operations o ON o.id = l.operation_id WHERE l.refund_id = f.id;
  SELECT o.actor_id INTO writer FROM commerce.receipts r JOIN commerce.operations o ON o.id = r.operation_id WHERE r.id = f.receipt_id;
  -- Refund of a receipt this person wrote, or again after one that failed and was then withdrawn, whatever became known later.
  SELECT coalesce(bool_or(second_person AND total >= coalesce(from_taka, 0)), false) INTO second FROM commerce.approval_rules
  WHERE (action = 'refund.ownReceipt' AND mine AND writer = me)
     OR (action = 'refund.afterFailed' AND EXISTS (SELECT FROM commerce.refunds g JOIN commerce.refund_withdrawals w ON w.refund_id = g.id
          JOIN commerce.transfers t ON t.refund_id = g.id JOIN commerce.transfer_results s ON s.transfer_id = t.id
          JOIN commerce.operations wo ON wo.id = w.operation_id JOIN commerce.operations so ON so.id = t.operation_id
          WHERE g.receipt_id = f.receipt_id AND g.id <> f.id AND s.kind = 'failed' AND wo.at > so.at));
  IF NEW.verdict = 'approved' AND second AND mine AND NEW.alone_reason IS NULL THEN
    PERFORM commerce.fail('second_person', 'Another person must agree, or say why alone');
  END IF;
  PERFORM commerce.recount(f.receipt_id);
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.refund_decisions FOR EACH ROW EXECUTE FUNCTION commerce.on_refund_decision();

CREATE FUNCTION commerce.on_withdrawal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE s commerce.refund_state;
BEGIN
  SELECT * INTO s FROM commerce.refund_state WHERE refund_id = NEW.refund_id;
  PERFORM commerce.need_own_operation(NEW.operation_id);
  PERFORM commerce.need_receipt(s.receipt_id);
  IF s.status <> 'approved' OR s.h <> NEW.amount_taka THEN PERFORM commerce.fail('refund_step', 'Only all that is still held, with nothing on its way'); END IF;
  PERFORM commerce.recount(s.receipt_id);
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.refund_withdrawals FOR EACH ROW EXECUTE FUNCTION commerce.on_withdrawal();

CREATE FUNCTION commerce.on_transfer() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE s commerce.refund_state; t commerce.receipt_state;
BEGIN
  SELECT * INTO s FROM commerce.refund_state WHERE refund_id = NEW.refund_id;
  IF commerce.need_own_operation(NEW.operation_id) IS NULL THEN PERFORM commerce.fail('person_needed', 'The Worker never sends money'); END IF;
  PERFORM commerce.need_receipt(NEW.receipt_id);
  IF EXISTS (SELECT FROM commerce.transfer_state WHERE receipt_id = NEW.receipt_id AND status IN ('sending', 'unknown')) THEN
    PERFORM commerce.fail('one_running', 'First the result of the one on its way', '23505');
  END IF;
  IF NEW.origin = 'app' THEN
    t := commerce.can_spend(NEW.receipt_id);
    IF s.status <> 'approved' OR s.h <> NEW.amount_taka THEN PERFORM commerce.fail('refund_step', 'Only an approved refund, and exactly what is held'); END IF;
    IF t.r + t.x + NEW.amount_taka > t.proven_taka THEN
      PERFORM commerce.fail('proven_limit', 'More than what is proven to have come');
    END IF;
  END IF;
  INSERT INTO commerce.transfer_state VALUES (NEW.id, NEW.receipt_id, CASE NEW.origin WHEN 'app' THEN 'sending' ELSE 'recording' END);
  PERFORM commerce.recount(NEW.receipt_id);
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.transfers FOR EACH ROW EXECUTE FUNCTION commerce.on_transfer();

CREATE FUNCTION commerce.on_transfer_result() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE s commerce.transfer_state; t commerce.transfers; act text;
BEGIN
  SELECT * INTO s FROM commerce.transfer_state WHERE transfer_id = NEW.transfer_id;
  SELECT * INTO t FROM commerce.transfers WHERE id = NEW.transfer_id;
  IF commerce.need_own_operation(NEW.operation_id) IS NULL AND NEW.kind <> 'unknown' THEN PERFORM commerce.fail('person_needed', 'The Worker only says that it does not know'); END IF;
  PERFORM commerce.need_receipt(s.receipt_id);
  IF s.status || '>' || NEW.kind NOT IN ('recording>completed', 'sending>unknown', 'sending>completed', 'sending>failed', 'unknown>completed',
      'unknown>failed', 'completed>disproved', 'failed>foundSent', 'disproved>foundSent') THEN
    PERFORM commerce.fail('transfer_step', s.status || ' to ' || NEW.kind);
  END IF;
  act := CASE WHEN s.status = 'recording' THEN 'transfer.external' WHEN NEW.kind IN ('failed', 'disproved', 'foundSent') THEN 'transfer.' || NEW.kind END;
  IF act IS NOT NULL THEN
    PERFORM commerce.need_approval(act, NEW.proposal_id, CASE act WHEN 'transfer.external' THEN s.receipt_id ELSE t.id END,
      coalesce(NEW.amount_taka, nullif(s.sent_taka, 0), t.amount_taka), NEW.txn_key, s.receipt_id,
      CASE t.origin WHEN 'external' THEN t.sent_by_user_id ELSE (SELECT actor_id FROM commerce.operations WHERE id = t.operation_id) END);
  END IF;
  IF NEW.kind = 'disproved' THEN
    IF EXISTS (SELECT FROM commerce.transfer_returns b WHERE b.transfer_id = t.id AND NOT EXISTS (SELECT FROM commerce.return_cancels c WHERE c.return_id = b.id)) THEN
      PERFORM commerce.fail('transfer_step', 'It came back, so it did leave');
    END IF;
    DELETE FROM commerce.outgoing_ids WHERE transfer_id = t.id;
  ELSIF NEW.txn_key IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(t.provider || ':' || NEW.txn_key, 0));
    IF EXISTS (SELECT FROM commerce.incoming_ids WHERE provider = t.provider AND txn_key = NEW.txn_key AND receipt_id IS NOT NULL) THEN
      PERFORM commerce.fail('own_transfer_id', 'A receipt has this ID', '23505');
    END IF;
    INSERT INTO commerce.outgoing_ids VALUES (t.provider, NEW.txn_key, t.id);
  END IF;
  UPDATE commerce.transfer_state SET status = CASE NEW.kind WHEN 'foundSent' THEN 'completed' ELSE NEW.kind END, sent_taka = coalesce(NEW.amount_taka, 0) WHERE transfer_id = t.id;
  PERFORM commerce.recount(s.receipt_id);
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.transfer_results FOR EACH ROW EXECUTE FUNCTION commerce.on_transfer_result();

CREATE FUNCTION commerce.on_return() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE s commerce.transfer_state;
BEGIN
  SELECT * INTO s FROM commerce.transfer_state WHERE transfer_id = NEW.transfer_id;
  PERFORM commerce.need_own_operation(NEW.operation_id);
  PERFORM commerce.need_receipt(s.receipt_id);
  PERFORM commerce.need_approval('return.record', NEW.proposal_id, NEW.transfer_id, NEW.amount_taka, NEW.txn_key, s.receipt_id,
    (SELECT CASE t.origin WHEN 'external' THEN t.sent_by_user_id ELSE o.actor_id END FROM commerce.transfers t
      JOIN commerce.operations o ON o.id = t.operation_id WHERE t.id = NEW.transfer_id));
  IF s.status <> 'completed' OR s.sent_taka < (SELECT sum(b.amount_taka) FROM commerce.transfer_returns b
      WHERE b.transfer_id = NEW.transfer_id AND NOT EXISTS (SELECT FROM commerce.return_cancels c WHERE c.return_id = b.id)) THEN
    PERFORM commerce.fail('return_limit', 'More came back than left');
  END IF;
  PERFORM commerce.take_incoming(NEW.provider, NEW.txn_key, NEW.distinct_no, NULL, NEW.id);
  PERFORM commerce.recount(s.receipt_id);
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.transfer_returns FOR EACH ROW EXECUTE FUNCTION commerce.on_return();

CREATE FUNCTION commerce.on_return_cancel() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE b commerce.transfer_returns; rid uuid;
BEGIN
  SELECT * INTO b FROM commerce.transfer_returns WHERE id = NEW.return_id;
  SELECT receipt_id INTO rid FROM commerce.transfer_state WHERE transfer_id = b.transfer_id;
  PERFORM commerce.need_own_operation(NEW.operation_id);
  PERFORM commerce.need_receipt(rid);
  PERFORM commerce.need_approval('return.cancel', NEW.proposal_id, b.id, b.amount_taka, b.txn_key, rid);
  DELETE FROM commerce.incoming_ids WHERE return_id = b.id;
  PERFORM commerce.recount(rid);
  RETURN NULL;
END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.return_cancels FOR EACH ROW EXECUTE FUNCTION commerce.on_return_cancel();

-- Rows that move no money still say truly who wrote them.
CREATE FUNCTION commerce.own_operation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN PERFORM commerce.need_own_operation(NEW.operation_id); RETURN NULL; END $$;
CREATE TRIGGER on_row AFTER INSERT ON commerce.proposals FOR EACH ROW EXECUTE FUNCTION commerce.own_operation();
CREATE TRIGGER on_row AFTER INSERT ON commerce.channel_versions FOR EACH ROW EXECUTE FUNCTION commerce.own_operation();
CREATE TRIGGER on_row AFTER INSERT ON commerce.statement_checks FOR EACH ROW EXECUTE FUNCTION commerce.own_operation();
CREATE TRIGGER on_row AFTER INSERT ON commerce.mismatches FOR EACH ROW EXECUTE FUNCTION commerce.own_operation();
CREATE TRIGGER on_row AFTER INSERT ON commerce.mismatch_resolutions FOR EACH ROW EXECUTE FUNCTION commerce.own_operation();

-- The second guard: a total only moves under the lock of its owner.
CREATE FUNCTION commerce.guard_item() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN PERFORM commerce.need_order(NEW.order_id); RETURN NEW; END $$;
CREATE TRIGGER guard BEFORE UPDATE ON commerce.item_state FOR EACH ROW EXECUTE FUNCTION commerce.guard_item();

-- ===== 16. Last step of every money operation =====
-- Works out the status, writes it, and says what changed. Events and audit are written by the Commerce module.
CREATE FUNCTION commerce.derive_status(order_ids uuid[]) RETURNS TABLE (changed_order uuid, new_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE s commerce.order_state; paid boolean;
BEGIN
  FOR s IN SELECT * FROM commerce.order_state o WHERE o.order_id = ANY (order_ids) ORDER BY o.order_id LOOP
    PERFORM commerce.need_order(s.order_id);
    SELECT bool_and(i.allocated_taka = i.price_taka) INTO paid FROM commerce.item_state i WHERE i.order_id = s.order_id;
    IF s.status = 'open' AND paid THEN
      UPDATE commerce.order_state o SET status = 'settled', settled_at = now() WHERE o.order_id = s.order_id;
      RETURN QUERY SELECT s.order_id, 'settled'::text;
    ELSIF s.status = 'settled' AND NOT paid THEN
      UPDATE commerce.order_state o SET status = 'reversed' WHERE o.order_id = s.order_id;
      RETURN QUERY SELECT s.order_id, 'reversed'::text;
    END IF;
  END LOOP;
END $$;

-- ===== 17. At commit: is what is written also true? =====
CREATE FUNCTION commerce.check_order() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE s commerce.order_state; n record;
BEGIN
  SELECT * INTO s FROM commerce.order_state WHERE order_id = NEW.order_id;
  SELECT count(*) AS items, bool_and(allocated_taka = price_taka) AS paid, sum(allocated_taka) AS put INTO n FROM commerce.item_state WHERE order_id = NEW.order_id;
  IF n.items = 0 THEN PERFORM commerce.fail('order_empty', 'An order has a course'); END IF;
  IF s.status = 'open' AND n.put > 0 AND NOT n.paid THEN PERFORM commerce.fail('order_partly_paid', 'All courses of the order, or none'); END IF;
  IF n.paid <> (s.status = 'settled') THEN PERFORM commerce.fail('order_status_stale', 'Call commerce.derive_status', '55000'); END IF;
  IF s.settled_at = now() AND NOT EXISTS (SELECT FROM commerce.outbox WHERE subject_id = s.order_id AND type = 'PaymentConfirmed') THEN
    PERFORM commerce.fail('order_event_missing', 'A settled order goes with its event', '55000');
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER check_commit AFTER INSERT OR UPDATE ON commerce.item_state DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION commerce.check_order();
CREATE CONSTRAINT TRIGGER check_commit AFTER INSERT ON commerce.order_state DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION commerce.check_order();

CREATE FUNCTION commerce.check_refund() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM commerce.refund_lines WHERE refund_id = NEW.refund_id) THEN PERFORM commerce.fail('refund_empty', 'A refund has lines'); END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER check_commit AFTER INSERT ON commerce.refund_state DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION commerce.check_refund();

CREATE FUNCTION commerce.check_attempt() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF NEW.verdict = 'confirmed' AND NOT EXISTS (SELECT FROM commerce.payment_attempts a JOIN commerce.orders o ON a.order_id IN (o.id, o.replaces_order_id)
      JOIN commerce.order_state s ON s.order_id = o.id WHERE a.id = NEW.attempt_id AND s.settled_at = NEW.at) THEN
    PERFORM commerce.fail('attempt_without_order', 'Confirmed only together with the order it pays');
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER check_commit AFTER INSERT ON commerce.attempt_decisions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION commerce.check_attempt();

CREATE FUNCTION commerce.check_transfer() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF (SELECT status FROM commerce.transfer_state WHERE transfer_id = NEW.transfer_id) = 'recording' THEN
    PERFORM commerce.fail('external_without_result', 'Money that already left is written with its proof');
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER check_commit AFTER INSERT ON commerce.transfer_state DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION commerce.check_transfer();

-- ===== 18. Rights =====
REVOKE ALL ON ALL TABLES IN SCHEMA commerce FROM ac_app;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA commerce FROM PUBLIC;
GRANT SELECT ON ALL TABLES IN SCHEMA commerce TO ac_app;
GRANT INSERT ON commerce.operations, commerce.channel_versions, commerce.orders, commerce.order_items, commerce.order_instructions,
  commerce.payment_attempts, commerce.attempt_decisions, commerce.proposals, commerce.proposal_decisions, commerce.receipts,
  commerce.receipt_id_corrections, commerce.allocations, commerce.corrections, commerce.reversals, commerce.voids, commerce.investigations,
  commerce.investigation_results, commerce.refunds, commerce.refund_lines, commerce.refund_decisions, commerce.refund_withdrawals,
  commerce.transfers, commerce.transfer_results, commerce.transfer_returns, commerce.return_cancels, commerce.statement_checks,
  commerce.mismatches, commerce.mismatch_resolutions TO ac_app;
-- Not money, so these may change.
GRANT INSERT, DELETE ON commerce.cart_items TO ac_app;
GRANT INSERT, DELETE ON commerce.attempt_contacts, commerce.refund_contacts TO ac_app;
GRANT UPDATE ON commerce.settings TO ac_app;
GRANT INSERT, UPDATE ON commerce.channel_status TO ac_app;
GRANT INSERT (id, type, version, subject_id, payload) ON commerce.outbox TO ac_app;
GRANT UPDATE (status, tries, next_try_at, last_error, done_at) ON commerce.outbox TO ac_app;
GRANT EXECUTE ON FUNCTION commerce.lock_rows, commerce.derive_status, commerce.order_deadline, commerce.order_expired TO ac_app;
DO $$ DECLARE t record; BEGIN
  FOR t IN SELECT g.tgname, g.tgrelid::regclass AS tab FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
    WHERE NOT g.tgisinternal AND c.relnamespace = 'commerce'::regnamespace LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ALWAYS TRIGGER %I', t.tab, t.tgname);
  END LOOP;
END $$;
