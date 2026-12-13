# Technical decisions

Key decisions made while building Alnitak, the alternatives considered and why each was chosen. Updated at the end of every phase.

## Phase 1: Foundation

### Repository and workflow

| Decision | Alternative | Why |
| --- | --- | --- |
| Monorepo with `api/`, `worker/`, `frontend/` and `docs/` | One repository per service | One place to review the whole project; each service still evolves in its own folder |
| Protected `main`, every change through a pull request | Pushing directly to `main` | Mirrors a team workflow: every change is reviewed and linked to an issue |
| Squash merge only | Merge commits or rebase | One commit per issue keeps the `main` history readable |
| Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`) | Free-form messages | The type of each change is clear at a glance |
| `.gitattributes` with `eol=lf` | Configuring each editor | The rule lives in the repository and applies to anyone who clones it |
| Prettier with a pinned version | Manual formatting | Consistent style without debate; pinning avoids mass reformatting on upgrades |

### API

| Decision | Alternative | Why |
| --- | --- | --- |
| Separate `app.js` (configuration) from `server.js` (startup) | A single entry file | Tests can import the app without opening a port |
| Node's built-in `--env-file-if-exists` | The `dotenv` package | One dependency fewer; the `if-exists` variant does not fail when no `.env` is present, as in CI |
| Validate environment variables in `config/env.js` | Reading `process.env` wherever needed | The API refuses to start and names the missing variable, instead of failing later with an unclear error |
| `pg` connection pool | One connection per request | Reuses open connections; opening a PostgreSQL connection is expensive |
| 5 second connection timeout | No timeout | A request never hangs when the database is unreachable |
| `/health` checks the database and returns `503` when it fails | A static `200` | Deployment platforms can detect an unhealthy instance |
| Graceful shutdown on `SIGINT` and `SIGTERM` | Exiting immediately | In-flight requests finish and database connections close cleanly |

### Database

| Decision | Alternative | Why |
| --- | --- | --- |
| Dedicated `alnitak_app` role | Using the `postgres` superuser | Least privilege: the application controls only its own database |
| `node-pg-migrate` with plain SQL migrations | An ORM (Prisma, Sequelize) or tables created by hand | Versioned, reversible schema changes in readable SQL, without an extra abstraction layer |
| `GENERATED ALWAYS AS IDENTITY` | `SERIAL` | The SQL-standard approach; prevents inserting IDs by hand by mistake |
| `CHECK` constraint for application status | An `ENUM` type | Adding a status is a simple constraint change |
| Unique index on `lower(email)` | `UNIQUE` on `email` | Prevents duplicate accounts that differ only in letter case |
| `TIMESTAMPTZ` | `TIMESTAMP` | Stores the time zone, avoiding errors between local time and UTC servers |
| Schema diagram in Mermaid | An image exported from a database tool | Lives as text next to the migrations and is updated in the same pull request |

## Phase 2: Authentication

### Language and structure

| Decision | Alternative | Why |
| --- | --- | --- |
| TypeScript run directly by Node.js (type stripping), `tsc --noEmit` only to check types | Compiling to `dist/` with `tsc`, or JSDoc with `checkJs` | No build step and no output folder. Type checking caught a misspelled config property that had cost a debugging session in Phase 1. Only erasable syntax is allowed: no `enum` or `namespace` |
| Environment variables validated with a zod schema | A manual list of required keys | The `env` type comes from the schema, and invalid values fail too: an empty `PORT` used to become `0` silently |
| Layers: routes, controllers, services, repositories | SQL inside route handlers | All SQL lives in one place, and business rules are tested with in-memory fake repositories |
| No abstraction for other database engines | A generic data layer | The schema uses PostgreSQL features on purpose (identity columns, `TIMESTAMPTZ`, expression indexes); the repository layer already contains a future change of engine |
| Dependencies passed as arguments, wired in `app.ts` | Modules importing the pool and each other directly | `app.ts` is the only place that connects real implementations; tests swap any piece |

### Errors and validation

| Decision | Alternative | Why |
| --- | --- | --- |
| One central error handler and an `HttpError` class | `try/catch` and responses in every route | Consistent JSON errors; Express 5 forwards rejected promises on its own |
| Body-parser errors keep their own status (`413`, `415`) | Treating every unknown error as `500` | A body that is too large is the client's error, not the server's |
| zod strips fields that are not in the schema | Passing the body through as received | Prevents mass assignment, such as sending `"role": "admin"` on registration |

### Authentication

| Decision | Alternative | Why |
| --- | --- | --- |
| argon2id for password hashing | bcrypt | OWASP's first recommendation; more resistant to GPU attacks |
| Password length capped at 128 characters | No upper limit | argon2 is slow on purpose, so huge passwords could be used to exhaust the server |
| Insert and catch error `23505` to detect duplicate emails | Checking whether the email exists before inserting | Checking first fails under concurrency. Tested: 10 simultaneous registrations give one `201` and nine `409` |
| Same `401` message and a decoy hash for unknown emails | Different responses, or skipping argon2 when the user does not exist | Prevents user enumeration through the message and through response time (measured 118 ms versus 2 ms without the decoy) |
| JWT access tokens (HS256, 1 hour) with `jsonwebtoken` | Server-side sessions | Stateless API; only the user id goes in the token, because a JWT is signed, not encrypted |
| Only `HS256` accepted when verifying | Accepting the algorithm named in the token | Blocks `alg: "none"` and algorithm-confusion attacks; covered by tests |
| No refresh tokens or server-side logout yet | Refresh token rotation | A JWT cannot be revoked before it expires; with a 1-hour lifetime this risk is accepted for now and documented as a future improvement |
| `BIGINT` ids returned as strings | Converting them to numbers | A `BIGINT` can exceed the largest integer JavaScript represents exactly; ids are identifiers, not numbers |
| Rate limit of 10 failed logins per IP in 15 minutes | No limit | Stops password guessing; successful logins do not count, so normal users are never blocked. Behind a proxy the app must set `trust proxy` |

### Testing

| Decision | Alternative | Why |
| --- | --- | --- |
| `node:test` with supertest | Jest or Vitest | Built into Node.js, no configuration; supertest calls the app without opening a port |
| Dedicated `*_test` database, and tests refuse to run against any other | Testing against the development database | Tests create users; they must never touch real data |
| Unique emails per test instead of truncating tables | Cleaning tables between tests | Node runs test files in parallel; truncating from one file could delete data another file is using |
| Integration tests for endpoints, unit tests with fakes for services | Only one kind | Integration tests prove the real flow; unit tests check business rules in milliseconds |
