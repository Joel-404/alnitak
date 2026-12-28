# Database

PostgreSQL schema, managed with versioned SQL migrations in `api/src/db/migrations`.

```mermaid
erDiagram
    users ||--o{ applications : "has"
    applications ||--o{ application_events : "has"
    users ||--o{ resumes : "has"
    applications ||--o{ match_analyses : "has"
    resumes |o--o{ match_analyses : "used in"
    users ||--o{ match_analyses : "owns"
    users ||--o{ ai_usage : "spends"

    users {
        bigint id PK
        text email UK "unique, case-insensitive"
        text password_hash
        text name
        boolean is_demo "true only for the demo account"
        timestamptz created_at
        timestamptz updated_at
    }

    applications {
        bigint id PK
        bigint user_id FK
        text company
        text position
        text job_url "nullable"
        text job_description "nullable"
        text platform "nullable"
        text work_mode "remote, hybrid, onsite"
        text status "saved by default"
        date applied_at "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    application_events {
        bigint id PK
        bigint application_id FK
        text from_status "null on the first event"
        text to_status
        text note "nullable"
        timestamptz changed_at
    }

    resumes {
        bigint id PK
        bigint user_id FK
        text title
        text content "plain text, up to 30,000 characters"
        timestamptz created_at
        timestamptz updated_at
    }

    ai_usage {
        bigint user_id PK,FK
        date day PK "UTC"
        integer calls
        bigint input_tokens
        bigint output_tokens
    }

    match_analyses {
        bigint id PK
        bigint user_id FK
        bigint application_id FK
        bigint resume_id FK "null if the CV was deleted"
        smallint score "0 to 100"
        jsonb result "verdict, summary, strengths, gaps, suggestions"
        text model
        text prompt_version
        text input_hash "SHA-256 of CV, offer, model and prompt version"
        integer input_tokens
        integer output_tokens
        timestamptz created_at
    }
```

## Constraints and indexes

| Table | Name | Purpose |
| --- | --- | --- |
| users | `users_email_lower_idx` | Unique index on `lower(email)`: prevents duplicate accounts that differ only in letter case |
| users | `users_single_demo_idx` | Partial unique index on `is_demo` where it is true: at most one demo account |
| applications | `user_id` foreign key | `ON DELETE CASCADE`: deleting a user removes their applications |
| applications | `status` check | Allowed values: `saved`, `applied`, `technical_test`, `interview`, `offer`, `rejected`, `withdrawn` |
| applications | `work_mode` check | Allowed values: `remote`, `hybrid`, `onsite` |
| applications | `applications_user_id_status_idx` | Speeds up the most common query: a user's applications filtered by status |
| application_events | `application_id` foreign key | `ON DELETE CASCADE`: deleting an application removes its history |
| application_events | `from_status` and `to_status` checks | Same allowed values as `applications.status`; `from_status` is null only for the first event |
| application_events | `from_status IS DISTINCT FROM to_status` | An event must change the status; a "change" to the same status is rejected |
| application_events | `application_events_application_id_changed_at_idx` | Reads an application's timeline in order without sorting the whole table |
| resumes | `user_id` foreign key | `ON DELETE CASCADE`: deleting a user removes their CVs |
| resumes | `title` and `content` length checks | 1 to 120 and 1 to 30,000 characters, the same limits the API validates. The content limit also caps the size of an AI prompt |
| resumes | `resumes_user_id_created_at_idx` | Lists a user's CVs newest first without sorting the whole table |
| match_analyses | `application_id` and `user_id` foreign keys | `ON DELETE CASCADE`: deleting an application or a user removes its analyses |
| match_analyses | `resume_id` foreign key | `ON DELETE SET NULL`: an analysis stays readable after its CV is deleted |
| match_analyses | `user_id` column | Copied from the application when the row is created, so the daily quota and the cache filter by user without a join |
| match_analyses | `score` and token checks | `score` between 0 and 100, token counts not negative |
| match_analyses | `match_analyses_application_id_created_at_idx` | Lists an application's analyses newest first |
| ai_usage | primary key `(user_id, day)` | One counter per user and UTC day. The quota adds to it in a single `INSERT ... ON CONFLICT DO UPDATE ... WHERE calls < limit`, so parallel requests cannot go over |

## Status history

- Creating an application inserts the row and its first event (`from_status` null) in one transaction.
- A status change updates `applications.status` only while it still holds the status the service checked (`WHERE status = ...`), and inserts the event in the same transaction. If another request changed the status first, nothing is written.
- The history is read joining `application_events` with `applications` filtered by `user_id`, ordered by `changed_at` and then `id`, using `application_events_application_id_changed_at_idx`.

## Match analyses

- Every row is one real model call whose answer was usable, except the demo account's samples (`model` is `handwritten-sample`, zero tokens). A cached answer returns the existing row and inserts nothing, and a failed call stores nothing, so the daily quota is a count of rows. It does not include calls that failed, even when the provider charged for them (a refusal, or an answer cut off by `max_tokens`).
- The cache looks up `user_id`, `application_id` and `input_hash` together, and returns the newest match. The hash covers the company, position, job description, CV text, model and prompt version, so changing any of them is a new analysis. `input_hash` has no index of its own: an application has few analyses, and `match_analyses_application_id_created_at_idx` already narrows the search to them.
- `score` is stored twice: inside `result`, which is what the API returns, and in its own column, where the database can check its range.

## Running migrations

```bash
cd api
npm run migrate -- up      # apply pending migrations
npm run migrate -- down    # revert the last migration
```

Any schema change must include an update to this document in the same pull request.
