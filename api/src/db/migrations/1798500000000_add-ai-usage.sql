-- Up Migration

-- One counter per user and UTC day. Counting rows of match_analyses was not enough: deleting an
-- application deletes its analyses, and an answer that could not be used never became a row.
CREATE TABLE ai_usage (
  user_id       BIGINT  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  day           DATE    NOT NULL,
  calls         INTEGER NOT NULL CHECK (calls >= 0),
  input_tokens  BIGINT  NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens BIGINT  NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  PRIMARY KEY (user_id, day)
);

-- 'sample' marks the handwritten analyses of the demo account, which never called a model.
INSERT INTO ai_usage (user_id, day, calls, input_tokens, output_tokens)
SELECT user_id, (created_at AT TIME ZONE 'UTC')::date, count(*), sum(input_tokens), sum(output_tokens)
FROM match_analyses
WHERE input_hash <> 'sample'
GROUP BY 1, 2;

-- Only the quota query used it.
DROP INDEX match_analyses_user_id_created_at_idx;

-- Down Migration

CREATE INDEX match_analyses_user_id_created_at_idx
  ON match_analyses (user_id, created_at);

DROP TABLE ai_usage;
