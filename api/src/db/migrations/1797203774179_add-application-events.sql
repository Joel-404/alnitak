-- Up Migration

CREATE TABLE application_events (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  application_id BIGINT      NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
  from_status    TEXT
                 CHECK (from_status IN ('saved', 'applied', 'technical_test', 'interview', 'offer', 'rejected', 'withdrawn')),
  to_status      TEXT        NOT NULL
                 CHECK (to_status IN ('saved', 'applied', 'technical_test', 'interview', 'offer', 'rejected', 'withdrawn')),
  note           TEXT,
  changed_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (from_status IS DISTINCT FROM to_status)
);

CREATE INDEX application_events_application_id_changed_at_idx
  ON application_events (application_id, changed_at);

-- Down Migration

DROP TABLE application_events;
