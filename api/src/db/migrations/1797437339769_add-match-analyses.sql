-- Up Migration

CREATE TABLE match_analyses (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Copied from the application when the row is created; quota and cache queries filter by it.
  user_id        BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  application_id BIGINT      NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
  -- The analysis stays readable if the CV is deleted later.
  resume_id      BIGINT      REFERENCES resumes (id) ON DELETE SET NULL,
  score          SMALLINT    NOT NULL CHECK (score BETWEEN 0 AND 100),
  result         JSONB       NOT NULL,
  model          TEXT        NOT NULL,
  prompt_version TEXT        NOT NULL,
  -- SHA-256 of everything that shaped the answer (CV, offer, model, prompt version).
  input_hash     TEXT        NOT NULL,
  input_tokens   INTEGER     NOT NULL CHECK (input_tokens >= 0),
  output_tokens  INTEGER     NOT NULL CHECK (output_tokens >= 0),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX match_analyses_application_id_created_at_idx
  ON match_analyses (application_id, created_at DESC);

CREATE INDEX match_analyses_user_id_created_at_idx
  ON match_analyses (user_id, created_at);

-- Down Migration

DROP TABLE match_analyses;
