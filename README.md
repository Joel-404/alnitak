# Alnitak

Job application tracker with AI-powered CV-to-offer matching.

Named after the star in Orion's Belt, one of the first references used to navigate the night sky.

**Live demo:** https://alnitak-web.onrender.com (press "View demo", no account needed)

**Live API:** https://alnitak.onrender.com ([`/health`](https://alnitak.onrender.com/health)). It runs on a free plan, so the first request after a pause takes about a minute.

## Try it

Open the [live demo](https://alnitak-web.onrender.com) and press "View demo". You can move the cards on the board; nothing is saved.

The same account works from the terminal. It has four applications with their history, a CV and three stored analyses, and it is read-only.

```bash
API=https://alnitak.onrender.com
TOKEN=$(curl -s -X POST $API/auth/demo | sed 's/.*"token":"\([^"]*\)".*/\1/')

curl -s $API/applications -H "Authorization: Bearer $TOKEN"
curl -s $API/applications/<id>/events -H "Authorization: Bearer $TOKEN"
curl -s $API/applications/<id>/matches -H "Authorization: Bearer $TOKEN"
```

The demo analyses are samples written by hand (`"model": "handwritten-sample"`), not output from Claude.

## Status

In development. The API and the web client are deployed, with authentication, applications, CVs, AI matching with cost control, and a demo account. The evals are written but have not been run against the real model yet. Next: the background worker.

## Web client

- **Sky map:** each application is a star. It climbs with every stage, its size is the CV match, and its color goes from cool to hot like real stars. Closed applications set below the horizon.
- **Board:** drag a card to another stage, or use its menu with the keyboard or a finger. Only the moves the API allows are accepted.
- **Application page:** its path, its history with notes, and the CV match with evidence for every strength.
- **Quick search:** Ctrl+K from any page.
- Light and dark mode, phone layout, and no violations in an axe audit (WCAG 2.1 AA) of the main screens.

## Tech stack

- **API:** Node.js, Express 5, TypeScript
- **Database:** PostgreSQL, versioned SQL migrations with node-pg-migrate
- **Authentication:** argon2id password hashing, JWT access tokens, rate limiting on login and registration
- **Validation:** zod for request bodies and environment variables
- **Tests:** `node:test` and supertest against a dedicated test database
- **Background worker:** TypeScript (planned)
- **AI:** Claude API with structured outputs, a provider interface with a fake for tests, per-user cache and daily quota, evals
- **Frontend:** React, Vite, TypeScript, Tailwind CSS, Vitest and Testing Library

## Architecture

```mermaid
flowchart LR
    user([User])

    subgraph client [Frontend]
        web[Web client<br/>React + Vite + Tailwind]
    end

    subgraph backend [Backend]
        api[REST API<br/>Node.js + Express + TS]
        worker[Background worker<br/>Node.js + TS]
    end

    claude[Claude API]
    db[(PostgreSQL)]
    mail[Email service]

    user --> web
    web -- HTTPS / JSON --> api
    api -- CV analysis --> claude
    api -- SQL --> db
    worker -- SQL --> db
    worker -- reminders, reports --> mail
```

The API handles authentication, applications and AI analysis. The worker runs scheduled jobs (reminders and weekly reports) and shares the same database, so it needs no API of its own. Currently implemented: the REST API (authentication, applications, CVs and AI analysis) and PostgreSQL.

Inside the API, each request flows through layers with one responsibility each:

```
routes → controllers → services → repositories → PostgreSQL
                       └──→ LlmClient → Claude API
```

Only repositories contain SQL and only `src/ai/` talks to the model provider, so business rules can be tested with in-memory fakes.

## API

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/` | No | API name, description and where to look next (`/health`, source code) |
| GET | `/health` | No | API and database status, and whether AI is configured; `503` when the database is unreachable |
| POST | `/auth/register` | No | Create an account. `409` if the email is already registered. `429` after 5 attempts in an hour from the same IP |
| POST | `/auth/login` | No | Returns a JWT valid for 1 hour. `429` after 10 failed attempts in 15 minutes |
| POST | `/auth/demo` | No | Returns a token for the read-only demo account, valid for 1 hour |
| GET | `/auth/me` | Bearer token | The authenticated user |
| DELETE | `/auth/me` | Bearer token | Delete the account with its applications, CVs and analyses. Needs the `password` in the body; `403` if it is wrong |
| POST | `/applications` | Bearer token | Create an application. `status` defaults to `saved`; its first history event is recorded in the same transaction |
| GET | `/applications` | Bearer token | The user's applications, newest first, with `total`. Query: `status`, `limit` (default 20, max 100), `offset` |
| GET | `/applications/journeys` | Bearer token | For each of the user's applications (at most 500 per account), its status history and the score of its newest analysis |
| GET | `/applications/:id` | Bearer token | One application |
| PATCH | `/applications/:id` | Bearer token | Partial update of `company`, `position`, `jobUrl`, `jobDescription`, `platform`, `workMode`, `appliedAt`; `null` clears an optional field. The status is not editable here |
| DELETE | `/applications/:id` | Bearer token | Delete an application and its history. `204` |
| POST | `/applications/:id/status` | Bearer token | Change the status and record it in the history, with an optional note. Moving to `applied` fills the application date if it is empty (optional `appliedAt`, today by default). `422` for a transition that is not allowed, `409` if another request changed the status first |
| GET | `/applications/:id/events` | Bearer token | The application's status history, oldest first |
| POST | `/applications/:id/match` | Bearer token | Compare one of the user's CVs (`resumeId`) with the application's job description using Claude: score 0 to 100, verdict, strengths with evidence, gaps, and suggestions. `201` for a new analysis, `200` with `cached: true` for an identical earlier one. `422` without a job description, `429` after the daily limit, `503` if AI is not configured |
| GET | `/applications/:id/matches` | Bearer token | The application's analyses, newest first |
| GET | `/ai/usage` | Bearer token | Today's analyses against the daily limit (and when it resets), and the analyses and tokens used this month |
| POST | `/resumes` | Bearer token | Store a CV as plain text (`title`, `content` up to 30,000 characters) |
| GET | `/resumes` | Bearer token | The user's CVs, newest first, without the full text (`contentLength` instead) |
| GET | `/resumes/:id` | Bearer token | One CV with its text |
| PATCH | `/resumes/:id` | Bearer token | Change the title or the text |
| DELETE | `/resumes/:id` | Bearer token | Delete a CV. `204` |

Another user's application or CV always returns `404`, so the API does not reveal which ids exist. A malformed id (`abc`, `0`, more than 18 digits) returns `400`.

With a demo token every write returns `403`. The one exception is `POST /applications/:id/match`, which answers with the stored analysis and never calls the model; without a stored one it returns `403`.

Allowed status transitions (`rejected` and `withdrawn` are final):

| From | To |
| --- | --- |
| `saved` | `applied`, `withdrawn` |
| `applied` | `technical_test`, `interview`, `offer`, `rejected`, `withdrawn` |
| `technical_test` | `interview`, `offer`, `rejected`, `withdrawn` |
| `interview` | `technical_test`, `offer`, `rejected`, `withdrawn` |
| `offer` | `rejected`, `withdrawn` |

Errors always share one shape: `{ "error": { "message": "...", "details": { ... } } }`.

## Project structure

```
alnitak/
├── api/                   Node.js + Express REST API (TypeScript)
│   ├── src/
│   │   ├── config/        Environment variables, validated with zod
│   │   ├── routes/        Endpoint definitions
│   │   ├── controllers/   HTTP in, JSON out
│   │   ├── services/      Business rules
│   │   ├── repositories/  The only layer with SQL
│   │   ├── ai/            LLM client interface, Anthropic and fake clients, prompts
│   │   ├── demo/          Demo account data and seed
│   │   ├── schemas/       zod request schemas
│   │   ├── middlewares/   Auth, validation, rate limiting, errors
│   │   ├── utils/         Errors and JWT helpers
│   │   ├── types/         Type extensions (Express request)
│   │   └── db/            Connection pool and migrations
│   ├── evals/             Evals for the match analysis (real model, run by hand)
│   └── tests/             Integration and unit tests
├── worker/                Scheduled jobs (planned)
├── frontend/              Web client (React)
│   ├── src/
│   │   ├── pages/         One component per screen
│   │   ├── applications/  Shared data, board, forms and rules of the stages
│   │   ├── sky/           Sky map: geometry and drawing
│   │   ├── matches/       CV match report
│   │   ├── resumes/       CV form
│   │   ├── components/    Page frame, workspace and quick search
│   │   ├── ui/            Buttons, fields, dialogs and messages
│   │   ├── api/           API client and response types
│   │   ├── session/       Signed-in user, demo flag and protected routes
│   │   ├── app.tsx        Routes
│   │   └── index.css      Tailwind and the theme colors
│   └── tests/             Component tests
└── docs/                  Diagrams and technical documentation
```

## Local setup

Requires Node.js 26 (it runs TypeScript files directly; the version is pinned in `api/.node-version` and `engines`) and PostgreSQL.

### Database

Create a dedicated user plus a development and a test database:

```sql
CREATE ROLE alnitak_app WITH LOGIN PASSWORD 'your_password';
CREATE DATABASE alnitak OWNER alnitak_app;
CREATE DATABASE alnitak_test OWNER alnitak_app;
```

See [docs/database.md](docs/database.md) for the schema diagram and constraints.

### API

```bash
cd api
npm install
cp .env.example .env              # fill in DATABASE_URL and JWT_SECRET
cp .env.test.example .env.test    # same, pointing to alnitak_test
npm run migrate -- up
npm run dev
```

`REGISTER_RATE_LIMIT` sets how many accounts one IP can create per hour (default 5). `.env.test` sets it to 1000 because the tests register hundreds of users.

`ANTHROPIC_API_KEY` is optional: leave it empty and everything except `POST /applications/:id/match` works, which answers `503`. `ANTHROPIC_MODEL` and `AI_DAILY_LIMIT` have defaults. The tests never call the real model.

`npm run seed:demo` creates the demo account locally.

Generate a `JWT_SECRET` (use a different one in each file):

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Health check: `GET http://localhost:3000/health`

### Web client

```bash
cd frontend
npm install
npm run dev     # http://localhost:5173
```

In development Vite forwards `/api` to `http://localhost:3000`, so start the API too. To use another one, such as the deployed API, change the target: `API_TARGET=https://alnitak.onrender.com npm run dev`. For a production build, `VITE_API_URL` is the public URL of the API.

### Checks

Both `api/` and `frontend/` have the same commands:

```bash
npm test              # in api/, applies pending migrations to the test database first
npm run typecheck
npm run format:check
```

### AI evals

`api/evals/` holds CV and job offer pairs with what a good analysis must do: a score range, gaps it must mention, skills it must not claim as strengths, and the language of the answer. The cases cover a strong match, a wrong stack, a missing must-have skill, a senior role for a student, a CV with an injected instruction, and Spanish and English texts.

```bash
npm run eval                  # all cases against the real model (needs ANTHROPIC_API_KEY, costs money)
npm run eval -- prompt-injection   # one case
```

Set `EVAL_INPUT_PRICE` and `EVAL_OUTPUT_PRICE` (USD per million tokens) to print the cost of a run. CI does not call the model: it tests the cases and the harness with a fake client.

## Deployment

The API runs on [Render](https://render.com) (web service) with a [Neon](https://neon.com) PostgreSQL database, both on free plans.

| Setting | Value |
| --- | --- |
| Root directory | `api` |
| Build command | `npm ci` |
| Start command | `npm run start:production` (applies pending migrations, refreshes the demo account, then starts the server) |
| Health check path | `/health` |

Environment variables:

| Variable | Value |
| --- | --- |
| `NODE_VERSION` | `26` |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon's **direct** connection string (not the `-pooler` one), with `sslmode=require` |
| `JWT_SECRET` | A new random value used only in production |
| `TRUST_PROXY` | `3`: Render adds three addresses to `X-Forwarded-For` (the client, Cloudflare and its own proxy). With a lower number the rate limits count a proxy, shared by many visitors; with a higher one a client could fake its address |
| `REGISTER_RATE_LIMIT` | Optional, defaults to `5` |
| `WEB_ORIGINS` | The web client's origin, such as `https://example.com` (no trailing slash). Several are separated by commas; without it browsers on other origins cannot read the API |
| `ANTHROPIC_API_KEY` | Optional. Without it the API runs and only the AI endpoints answer `503` |
| `ANTHROPIC_MODEL` | Optional, defaults to `claude-haiku-5-5` |
| `AI_DAILY_LIMIT` | Optional, real model calls per user per UTC day, defaults to `10` |

Render sets `PORT` itself. The migrations use the direct connection because they take a PostgreSQL advisory lock, which a transaction-mode pooler does not keep between statements.

On the free plan the service sleeps after 15 minutes without traffic, so the first request after a pause takes about a minute.

The web client is a separate static site on Render. It never sleeps.

| Setting | Value |
| --- | --- |
| Root directory | `frontend` |
| Build command | `npm ci && npm run build` |
| Publish directory | `dist` |
| `VITE_API_URL` | `https://alnitak.onrender.com` (read at build time, so a change needs a new deploy) |
| Rewrite rule | `/*` to `/index.html`, so inner pages work when they are opened directly or reloaded |

Its address has to be in the `WEB_ORIGINS` of the API.

## Challenges

Real problems found while building the project and how they were solved.

- **WSL could not reach PostgreSQL on Windows.** The API failed with `Connection refused`. `ip -4 addr` showed a `172.x` address: WSL was in NAT mode, so `localhost` did not point to Windows. Switching WSL to mirrored networking fixed it, verified with `psql` before touching any code.
- **A silent typo broke the database connection.** `/health` reported the database as unreachable while PostgreSQL was running. Logging the real error revealed `client password must be a string`. Tracing the value step by step (environment config, then the pool options) found a misspelled property: JavaScript returned `undefined` without any error, and the driver fell back to default credentials. Migrating to TypeScript later made this class of bug a compile-time error.
- **Login response times revealed which emails were registered.** The error message was the same for a wrong password and an unknown email, but timing was not: about 118 ms versus 2 ms, because argon2 only ran when the user existed. Verifying the password against a decoy hash for unknown emails brought both cases to the same range.
- **Concurrent registrations with the same email.** Checking whether an email exists before inserting can let two simultaneous requests both pass. Instead, the insert relies on the unique index and maps PostgreSQL error `23505` to `409`. Tested with 10 simultaneous requests: one `201`, nine `409`, no `500`.
- **The wrong Node.js runtime.** `npm run dev` looked for `C:\Windows\src\server.js`: WSL was using the Windows Node.js inherited through the `PATH`. Installing Node.js inside Linux with nvm fixed it.
- **Two simultaneous status changes could both succeed.** The service reads the current status, checks the transition and then updates. Two requests arriving together read the same status, both pass the check and both write an event, leaving a history that contradicts itself. The update now only applies `WHERE status = <the status that was read>`, in the same transaction as the event, so the second request matches no row and gets `409`. A repository test runs two changes on the same row at once and checks that only one event is written.
- **A concurrency test that could not fail.** The first endpoint test for simultaneous changes still passed with the protection removed, because the requests ran one after another. The guarantee is now checked at the repository level, where two updates really overlap. The endpoint test also had a flaky assertion: with targets like `interview` and `offer`, two requests can both succeed legitimately one after the other, so it now sends only final statuses.
- **A refusal looked like broken output.** The first AI client used the SDK's `messages.parse()`, which throws on any text that is not JSON. When the model declined to answer, the app reported "invalid output" instead of a refusal. Switching to `messages.create()` and checking `stop_reason` before parsing separates a refusal from an answer cut off by `max_tokens`. A test drives the real SDK with a fake `fetch` that returns each case.
- **A test configuration that was ignored.** The trust proxy tests set `process.env` at the top of the file and then imported the app, but the settings had no effect. Static `import` statements run before any code in the module, so the config had already been read. The tests now set the variables first and import the config and the app dynamically with `await import()`.
- **Windows line endings.** Files edited in Windows mode were committed with CRLF. A `.gitattributes` rule plus `git add --renormalize` normalized the whole repository to LF and prevents it from happening again.

See [docs/decisions.md](docs/decisions.md) for the technical decisions behind the project.

## License

MIT
