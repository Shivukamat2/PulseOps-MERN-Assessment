# PulseOps MERN project assessment


**Service Reliability & Incident Management Platform**

PulseOps monitors the availability and response time of websites and HTTP APIs. It gives developers a local dashboard for monitor management, check history, estimated uptime, and incident timelines.

## Problem statement

Websites and APIs can become unavailable or slow without an obvious, centralized signal. PulseOps periodically checks configured public endpoints, records the observed HTTP result, and turns repeated failures into incidents so a developer can see service health and recovery in one place.

PulseOps is an internship-assessment MVP intended for a local demonstration. It is not a hosted, multi-user monitoring service.

## Implemented features

- Create, inspect, edit, pause/resume, manually check, and delete monitors.
- Configure an HTTP(S) URL, GET or HEAD method, expected status code, timeout, and check interval.
- Automatically check active monitors using a local `node-cron` scheduler.
- Record check status, HTTP status code, measured elapsed response time, timestamp, and safe failure reason in MongoDB.
- Update current monitor status, last-check time, and next scheduled check.
- Estimate uptime from the latest stored check samples; show average response time, recent check outcomes, and response-time charts.
- Open an incident after two consecutive failed checks and resolve it when a later check succeeds.
- Browse paginated check and incident history.
- Search monitors; filter by status/activity; sort by name, status, or response time.
- Show loading, empty, refresh, validation, success, and error states in the dashboard.
- Refresh monitor and history data every 15 seconds.
- Keep the Express application separate from the local HTTP server startup.

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React 19, Vite 8, Tailwind CSS 4, Recharts, Axios, Lucide React |
| Backend | Node.js (ES modules), Express 5, Mongoose 9 |
| Database | MongoDB Atlas |
| Validation and security | Zod, Helmet, CORS allowlist, `ipaddr.js`, DNS validation and pinning |
| Scheduling | `node-cron` |
| Tests | Node.js built-in test runner, `assert`, `fetch`, Supertest |

## Architecture

```mermaid
flowchart LR
  Browser["React dashboard<br/>Vite + Tailwind"] -->|"Axios /api"| Express["Express 5 API<br/>127.0.0.1:5000"]
  Express --> Validation["Zod validation<br/>routes/controllers"]
  Validation --> Services["Monitor and monitoring services"]
  Services --> Mongo[("MongoDB Atlas<br/>Monitors · CheckResults · Incidents")]
  Scheduler["node-cron<br/>15-second scheduler"] --> Due["Active monitors<br/>whose nextCheckAt is due"]
  Due --> Runner["Single-flight check runner<br/>maximum 5 active checks"]
  Runner --> SafeCheck["Validated HTTP(S) check<br/>DNS pinning · timeout · no redirects"]
  SafeCheck --> Websites["Public monitored websites/APIs"]
  SafeCheck --> Services
  Services --> Mongo
```

The Express app (`server/src/app.js`) configures middleware and routes but does not listen for HTTP connections. `server/src/server.js` loads dotenv, connects to MongoDB, binds the API to `127.0.0.1`, starts the scheduler, and handles graceful shutdown.

## Monitoring and incident workflow

1. A monitor is created with an initial `nextCheckAt`; an inactive monitor is skipped by the scheduler.
2. The scheduler checks due active monitors on a 15-second cron tick, initially also running a tick at startup. It limits each due-monitor query to 100 records.
3. Checks pass through a single-flight runner: duplicate in-flight checks for the same monitor share work, and no more than five checks run concurrently.
4. The HTTP checker accepts only HTTP(S) URLs without embedded credentials. It validates every DNS answer, rejects private/reserved addresses, pins the request to a validated public address, disables redirects/proxies, and enforces the monitor timeout.
5. A check is `up` only when the received HTTP status equals the monitor's configured expected status. A response mismatch or safe transport failure is recorded as `down`. Response time is elapsed check time in milliseconds.
6. PulseOps stores each check, updates the monitor's `currentStatus`, `lastCheckedAt`, `nextCheckAt`, and consecutive-failure count.
7. Two consecutive failed checks open an incident. A successful check resolves the open incident and resets the failure count. Manual checks use the same check runner and persistence workflow.

Check results are retained by a MongoDB TTL index for 30 days. Monitor deletion removes its monitor, check results, and incidents together.

## Project structure

```text
PulseOPs/
├── client/
│   ├── src/
│   │   ├── api/                 # Axios client and monitor API calls
│   │   ├── components/          # Sidebar, forms, monitor table/detail, charts, feedback
│   │   ├── utils/               # Formatting and dashboard metrics
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── tests/                   # Built-in dashboard metrics tests
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── config/               # MongoDB connection
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/               # Monitor, CheckResult, Incident
│   │   ├── routes/
│   │   ├── scheduler/
│   │   ├── services/             # CRUD, monitoring, secure HTTP checks
│   │   ├── utils/
│   │   ├── validators/
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   ├── .env.example
│   └── package.json
├── docs/
│   └── code0-usage.md
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

## Prerequisites

- Node.js `^20.19.0` or `>=22.12.0` (required by the installed Vite release) and npm.
- A MongoDB Atlas cluster and database user.
- Network access to public websites that you want to monitor.

## Installation and MongoDB Atlas configuration

1. Create a MongoDB Atlas cluster and a database user with access to the PulseOps database.
2. In Atlas Network Access, allow the development machine's current public IP. Avoid broad network access for real credentials.
3. Copy the server example environment file and replace the URI placeholders with the Atlas connection string. URL-encode special characters in the database user's password.

PowerShell, from the repository root:

```powershell
Set-Location .\server
npm install
Copy-Item .env.example .env
```

Set the following values in the local `server/.env` file:

```dotenv
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://<db-user>:<db-password>@<cluster-host>/pulseops?retryWrites=true&w=majority
```

The values above are placeholders, not credentials. Keep the real `.env` local; the root `.gitignore` excludes `.env*` while allowing `.env.example`.

Install the frontend dependencies separately:

```powershell
Set-Location .\client
npm install
Copy-Item .env.example .env
```

`client/.env.example` contains:

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:5000/api
```

The frontend has a matching default API URL, so this override is optional for the local setup.

## Start the application

Run the backend in one terminal:

```powershell
Set-Location .\server
npm run dev
```

Run the frontend in another terminal:

```powershell
Set-Location .\client
npm run dev
```

Open the Vite URL shown by the dev server (normally `http://127.0.0.1:5173`). The API listens on `http://127.0.0.1:5000`; its health endpoint is `http://127.0.0.1:5000/api/health`.

The API is deliberately bound to loopback for local demonstration. It is not reachable as a public service without changing the deployment architecture and security controls.

## API reference

Base URL: `http://127.0.0.1:5000/api`

Monitor list and history endpoints accept `page` (default `1`) and `limit` (default `20`, maximum `100`). Successful JSON responses use a `data` property; paginated endpoints also return `pagination`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | API/database health and ISO timestamp; HTTP 200 when MongoDB is connected, otherwise 503 |
| `GET` | `/monitors` | Paginated monitor list |
| `POST` | `/monitors` | Create monitor; returns 201 |
| `GET` | `/monitors/:id` | Get one monitor |
| `PATCH` | `/monitors/:id` | Update supplied monitor fields |
| `DELETE` | `/monitors/:id` | Delete monitor and associated history; returns 204 |
| `POST` | `/monitors/:id/check` | Run an immediate check and return `{ checkResult, monitor }` |
| `GET` | `/monitors/:id/checks` | Paginated check history, newest first |
| `GET` | `/monitors/:id/incidents` | Paginated incident history, newest first |

Example create request:

```json
{
  "name": "Public website",
  "url": "https://example.com",
  "description": "Homepage availability",
  "intervalSec": 300,
  "timeoutMs": 10000,
  "method": "GET",
  "expectedStatus": 200,
  "isActive": true
}
```

`name` and `url` are required. The URL must use HTTP or HTTPS and cannot include credentials. `intervalSec` is limited to 30–3600 seconds, `timeoutMs` to 1000–30000 milliseconds, `method` to `GET` or `HEAD`, and `expectedStatus` to 100–599. Unknown request fields are rejected.

The manual-check route returns HTTP 200 when the check was executed and recorded, even if its health result is `down`. Read `data.checkResult.status` (`up` or `down`) for the monitored endpoint result. Check results include `statusCode`, `responseTimeMs`, `checkedAt`, and a safe `error` message when applicable.

Invalid input returns HTTP 400; missing monitors return 404. The API returns JSON errors without stack traces.

## Security and reliability

- Helmet security headers; Express `X-Powered-By` is disabled.
- JSON request bodies are limited to 100 KB.
- CORS allows the configured `CLIENT_URL` (default `http://localhost:5173`) and its local `127.0.0.1` alias. It does not allow arbitrary browser origins.
- Zod request validation uses strict schemas, validates ObjectId format, restricts methods, and rejects unsafe URL protocols and embedded credentials.
- SSRF protection resolves all DNS records and rejects a target if any answer is private or reserved. The connection is pinned to one validated public address to prevent DNS rebinding between validation and request.
- Redirects and proxy use are disabled. HTTP checks have a bounded timeout and accept only GET/HEAD.
- Check concurrency is capped at five active checks, with duplicate in-flight checks for a monitor coalesced.
- The backend binds to `127.0.0.1` and starts monitoring only after MongoDB connects.
- No credentials are required by the frontend or stored in monitor URLs. Database credentials belong only in the ignored local server environment file.

## Testing and verification

Backend tests use Node's built-in test runner. The integration suite talks to the live local API and creates a uniquely named temporary monitor, then deletes that test record.

```powershell
# Terminal 1: start the backend without watch mode for live integration tests.
Set-Location .\server
npm start

# Terminal 2:
Set-Location .\server
npm test
```

Focused dashboard pagination helper tests and the production frontend build:

```powershell
Set-Location .\client
node --test tests/metrics.test.js
npm run build
```

Latest verified results (2026-12-16):

- Backend (`npm --prefix server test`): **25 passed, 0 failed, 0 skipped**. Live checks verified scheduler execution, manual check result/status/response-time persistence, check and incident history, incident creation after repeated failures, recovery/resolution, monitor activation/deactivation, and test-record cleanup. SSRF, DNS pinning, redirect, timeout, validation, and concurrency tests also passed.
- Dashboard pagination helper (`node --test client/tests/metrics.test.js`): **3 passed, 0 failed, 0 skipped**.
- Frontend production build (`npm --prefix client run build`): **passed** (Vite transformed 2,900 modules).
- Browser testing: **not performed**.
- Frontend lint/no-undef: **not performed**; no lint script is configured in `client/package.json`.

## Known limitations

- This is a local, single-process demonstration with no authentication, user accounts, alert delivery, or distributed scheduler/queue.
- Uptime is an estimate based on available stored check samples (the dashboard loads up to the latest 100 checks per monitor), not a calendar-time SLA calculation. Old check results expire after 30 days.
- The scheduler scans at 15-second ticks, but each monitor's configured interval is at least 30 seconds; actual execution can occur after a tick boundary.
- Only exact expected HTTP status matches count as up; redirects are not followed.
- Browser behavior has not been validated by an automated browser test. The frontend build and API integrations were tested separately.
- Network/firewall, DNS, target-site throttling, and Atlas availability can affect live checks.

## Troubleshooting

### Dashboard cannot reach the API

Confirm the backend is listening on `127.0.0.1:5000` and `/api/health` reports a connected database. The frontend defaults to `http://127.0.0.1:5000/api`; set `VITE_API_BASE_URL` if the API runs elsewhere. The local CORS issue was caused by a mismatch between `localhost:5173` and `127.0.0.1:5173`; the server now explicitly permits those two local origins when using the default client origin. For a different frontend origin, set `CLIENT_URL` to that exact origin. Do not disable CORS.

### API connection resets during integration tests

A previous live test run received `ECONNRESET` during a scheduled check, followed by `ECONNREFUSED`; the listening process was replaced during the run. No persistent backend log files were available, so the precise process-exit trigger could not be confirmed. Starting the backend with `npm start` (without Node watch mode) was stable in the subsequent full test run, which passed **25/25**. Use `npm start` for live integration testing; if the issue recurs, retain the backend terminal output so the exit cause can be diagnosed rather than inferred.

### Blank page with `formatUptime is not defined`

This runtime error was fixed by importing `formatUptime` from the frontend formatting utilities. The formatter now renders unavailable (`—`) when there are no recorded checks. Rebuild the client after updating source.

### Create/delete appears to fail after the API operation

The monitor-total update helper was found nested inside the concurrency worker even though create/delete handlers call it from the dashboard. It has been moved into App scope, with pagination arithmetic covered by the focused helper tests. If the dashboard still shows a stale total, refresh the dashboard and check the API response before retrying an operation.

### MongoDB startup fails

Verify the `MONGODB_URI` placeholder was replaced in the local server environment, the database username/password are correct and URL-encoded, and Atlas Network Access permits the current development IP. The server intentionally prints sanitized startup diagnostics; it does not print the connection string.

### Monitor reports down

Check the stored HTTP status, safe failure reason, and configured expected status. PulseOps treats redirects as responses rather than following them, and marks a check up only for an exact expected-status match. Unsafe/private DNS answers are intentionally blocked.

## Screenshots

No PulseOps application screenshots were supplied, so dashboard or monitor-detail images are not linked here. The supplied images show the CodeZero development workspace rather than the running application; the cropped development screenshots are documented in [the Code0 development activity record](docs/code0-usage.md#additional-development-screenshots). MongoDB Atlas screenshots remain excluded because they contain database-user, cluster/account, or IP information.

## Author

**Shivanand Kamat**
