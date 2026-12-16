-- Up Migration

CREATE TABLE resumes (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title      TEXT        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  content    TEXT        NOT NULL CHECK (char_length(content) BETWEEN 1 AND 30000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX resumes_user_id_created_at_idx ON resumes (user_id, created_at DESC);

-- Down Migration

DROP TABLE resumes;
