-- Up Migration

ALTER TABLE users ADD COLUMN is_demo BOOLEAN NOT NULL DEFAULT false;

-- At most one demo user.
CREATE UNIQUE INDEX users_single_demo_idx ON users (is_demo) WHERE is_demo;

-- Down Migration

DROP INDEX users_single_demo_idx;

ALTER TABLE users DROP COLUMN is_demo;
