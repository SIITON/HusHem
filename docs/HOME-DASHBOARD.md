# Hemma | Home dashboard for the Synology DS923+

**First useful release** — Open a local page on your phone. See when to leave for the train, whether there’s a drier hour for walking the dog, what’s on the household list and whether the NAS apps are responding. Jump directly into a workout, a chess review or the Catan spectator screen. The dashboard remains useful when the internet is down.

## 1. Paste this into Codex

> Read HOME-DASHBOARD.md, the applicable AGENTS.md files, SYNOLOGY.md and NEW-CONTAINER.md. Inspect HusKassan and the actual services present in this workspace. Build HomeDashboard in the ordered slices in section 7. Implement and verify one usable slice at a time, then continue. Keep a progress checklist with evidence. Use local synthetic fixtures for missing services. Keep the dashboard independent of other repositories. Do not edit other apps, commit, push, publish images, deploy to the NAS or touch live household data. Hand over tested commands, screenshots and exact DSM instructions. List any checks that still need a real device.

**Working decisions.** Use `HomeDashboard/`, image and container `home-dashboard`, display name **Hemma**. Reuse an existing project if found. Use the same Node, Vue and SQLite conventions as HusKassan. One app container runs the UI, API and scheduled fetches. Other apps keep their own databases, versions and release schedules. No need for a message broker, separate monitoring stack or dashboard plug-in system.

## 2. What the household sees

Design around decisions, with one large timely action and a few small cards. All examples below are invented fixtures. The live app starts with setup prompts, never convincing fake data.

| Placement | Example Swedish copy | Interaction |
| --- | --- | --- |
| Header | Onsdag 07:31 · Hemma | Clock, last refresh, privacy and settings |
| Primary | Gå om 3 min · Avgång 07:42 | Show walking time, margin, following departures and delays |
| Outside | Hundpromenad 08–09 · 10 % risk för nederbörd | Open six-hour forecast strip |
| Shared list | Handla · 3 kvar | Tap to tick, type one line to add, undo |
| Apps | HusKassan · Tärningar · Jellyfin · Hemmagym · Schack | One tap opens the intended app route |
| This week | 2 träningspass · 3 schackpartier att gå igenom | Open the source app’s relevant screen |
| Attention | Tärningar svarar inte · senast nåbar 07:26 | Show status history and retry |

### Layout and behaviours

- **Phone** at `#/idag`. Lead with imminent departures during a configured commute window. Otherwise promote the list, dog walk or active game. Use a single column and a compact shortcut row. Bottom navigation is **Idag**, **Lista**, **Historik**, **Inställningar**. Preserve position after returning from another app.
- **Desktop** at the same route. Use a restrained three-column grid with a wide first card, generous whitespace, warm neutral background, graphite text and deep teal action colour. Use tabular digits, subtle SVG trends and 48 px touch targets. Only failures deserve strong red emphasis. No fake precision or ornamental gauges.
- **TV** at `#/tv`. Fit a 1920 × 1080 screen without scrolling, including time, weather, departures and approved app status. Large type, no hover dependency, no editing, optional dim theme. Exclude amounts, tasks, personal measurements, usernames, calendar details and all credentials by default. Server must return a separate minimal payload. See access limits in section 5.
- In settings allow ordering, hiding, pinning and resetting cards per layout. Provide up/down buttons as well as optional drag controls. Save with revision checks. Use `sv-SE`, local currency conventions, metric units and Stockholm calendar dates. Handle midnight and daylight-saving transitions.
- On first launch choose a household name, add named shortcuts, enable any desired data sources and preview the TV presentation. Make every integration optional. A user with no API connections gets a functioning launcher and shared shopping list.

## 3. Build the first useful features

### A. Shared household list

Keep one shared list with fast add, quantity as free text, optional category, complete, restore and archive completed items. On mobile, Enter adds another line without hiding the keyboard. Give each add a stable client ID. Use explicit desired completion state and expected revision. A timeout followed by a retry must not duplicate an item. Two phones checking the same item must never uncheck it. On conflicting edits show the newer value and retain the draft. Poll visible list views every five seconds using a revision or ETag. Distinguish saved, pending and failed edits. No full offline sync requirement in v1.

### B. Launcher and status

1. Ask for the **browser URL** separately from the optional **server connection**. Preserve fragments such as `/#/tv`. Only HTTP(S) links without embedded credentials. No automatic LAN discovery. A shortcut alone never triggers a server fetch.
2. Seed optional templates for HusKassan, Catan dice tracker, Jellyfin, HomeGym and ChessAnalyzer. Inspect the repo before choosing health paths, response schemas and ports. Link-only cards say **Genväg**, never **Offline**. Do not assume a planned app exists.
3. For verified local health endpoints poll once per minute centrally with a three-second timeout. Require the documented success payload. Classify refused access, invalid response, timeout and unreachable separately. On one failure mark degraded, on two consecutive failures mark unavailable, on a valid response recover. Log state transitions. Silence during dashboard downtime is unknown.
4. Calculate seven-day observed availability from successful probes divided by all completed validly scheduled probes, including failed attempts. Display sample count, unknown periods and median successful response time. Exclude paused, unconfigured and missing checks. Keep minute samples for 14 days and daily aggregates for one year. Avoid writing identical payloads on every browser refresh.

### C. The next departure you can catch

Optional Stockholm integration using [SL Transport](https://www.trafiklab.se/api/other-apis/sl/transport/) and its [licence](https://www.trafiklab.se/api/other-apis/sl/licence/). The transport endpoints currently require no API key. Explain the Trafiklab registration and terms during setup, link and credit Trafiklab.se in the card, and keep only temporary response caches. Do not archive departure data or put it in backups.

- Fetch `https://transport.integration.sl.se/v1/sites?expand=true` when setting up a stop. Search locally within the temporary response. Save the selected site ID, a user-chosen label, preferred line and direction, walking minutes, buffer and active weekdays/hours. Never guess the home stop.
- Use `https://transport.integration.sl.se/v1/sites/{siteId}/departures`. Filter by line designation and direction. Respect operational states and deviations. Skip cancelled, departed and otherwise unusable services. Use a valid expected timestamp or fall back to scheduled with a visible timetable label. Interpret offset-free local times in Europe/Stockholm. Never parse the free-text countdown as an instant.
- Compute `leaveAt = departureAt − walkingMinutes − bufferMinutes`. Sort by departure and select the first reachable option. At 07:31 with six minutes of walking and two minutes of margin, skip 07:37. For 07:42 show **Gå om 3 min** and **07:34**. With less than a minute left show **Gå nu**. Recalculate from absolute timestamps on wake.
- Poll once per site per minute while the card is visible in an active window, with shared caching across devices. Honour provider limits and 429 backoff. At 120 seconds without fresh data remove the actionable countdown. Show **Tidtabellen kunde inte uppdateras** and a source link. Never advise leaving on an expired feed.

### D. Dog-walk window

Use the [Open-Meteo forecast API](https://open-meteo.com/en/docs) for optional non-commercial household use under its [terms](https://open-meteo.com/en/terms). Show linked attribution and label the recommendation as locally calculated. Explain that approximate coordinates leave the LAN. Let the user opt in and choose rounded coordinates. No continuous location tracking.

```text
GET https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&hourly=temperature_2m,precipitation_probability,precipitation,wind_speed_10m&wind_speed_unit=ms&timeformat=unixtime&timezone=Europe%2FStockholm&forecast_days=2
```

Refresh every 30 minutes. Build the next six complete one-hour slots from Unix timestamps. Precipitation fields describe the preceding hour, so use the value ending at 09:00 for 08:00–09:00. Rank eligible slots by lower precipitation probability, then smaller precipitation amount, lower wind and earlier start. Display the actual forecast beside the recommendation. Treat missing values as unknown. Do not convert a gap to a dry forecast. Show stale status after 60 minutes and suppress recommendations after two hours. Test the final hours of the day and both clock changes.

## 4. Local integrations without coupling the apps

Use an adapter per provider with `fetch → validate → normalize → cache`. A dashboard request reads local state and schedules a refresh if due. Never hold the page open waiting for every service. One failed source affects only its own card.

| Source | First release | Later, with an explicit summary API |
| --- | --- | --- |
| HusKassan | Shortcut and verified health | Private monthly remaining budget, in integer öre with period and currency |
| Catan | Link to configured spectator route | Game active, roll count, latest roll and link to watch |
| Jellyfin | Shortcut | Optional private resume shortcut after verifying permissions |
| HomeGym | Shortcut when installed | Completed sessions this week and next workout link, no scale readings |
| ChessAnalyzer | Shortcut or optional contract below | Finished games awaiting review and practice positions due |

Proposed contract for a compatible producer is `GET /api/dashboard/v1/summary` with a dedicated read-only bearer token. Example response from ChessAnalyzer, shared with the chess brief.

```json
{
  "schemaVersion": 1,
  "source": "chess-analyzer",
  "asOf": "2026-12-20T14:00:00Z",
  "metrics": { "unreviewedGames": 3, "duePositions": 2 },
  "actionPath": "/#/review"
}
```

Allow only known schema, source, fields, integer bounds and registered action paths. Construct the final link against the configured browser origin. Missing summary support falls back to the shortcut. A successful poll with old source data must retain the original **as of** time. Keep `lastAttemptAt`, `lastSuccessAt`, `asOf`, status and next retry distinct. Never open another app’s SQLite file, parse its HTML or use a write-capable session to collect metrics.

## 5. Boundaries and storage

- Keep provider origins, paths and secrets in server configuration. Example names are `CHESS_INTERNAL_ORIGIN`, `CHESS_SUMMARY_TOKEN` and `CHESS_BROWSER_URL`. A container’s localhost is itself. Use a reachable configured NAS address and mapped port or an existing shared Docker network. Verify from the running container. Do not assume container names resolve on the default bridge.
- Only server-configured destinations get probes. Resolve source IDs against an exact list of allowed origins, ports and paths. Disable redirects, limit by time and response size, constrain resolved addresses to configured targets and keep secrets scoped per source. Never expose a general URL fetch endpoint. Plain launcher links are strictly separate. No Docker socket, NAS admin credentials or mounted sibling data. Follow [OWASP guidance on server-side requests](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).
- Require configured owner authentication before enabling private integrations. With a shared password any signed-in browser can access owner features. The TV route is presentation privacy only. For a guest-accessible TV, implement a separate revocable read-only session limited to TV data or keep it on a trusted device. Never put secrets in hashes, query strings, HTML, logs or exports. Do not send the private bootstrap response to the TV.
- SQLite tables should cover `settings`, `shortcuts`, `layouts`, `list_items`, `source_state`, `health_samples`, `health_daily` and `status_events`. Use stable IDs, UTC timestamps, revisions, uniqueness on source and scheduled minute, and indexes on source plus time. Keep weather, transit and private summary bodies in memory. Persist user configuration and allowed health history only.
- Bound background concurrency, coalesce simultaneous refreshes, jitter startup work, honour Retry-After and cap exponential backoff. Stop polling hidden browser tabs. On resume get one fresh snapshot. Avoid a database write per timer tick.

## 6. API and project layout

Keep provider calls in `server/src/adapters/`, scheduling in `server/src/scheduler/`, migrations and queries in `server/src/db/`, Vue cards in `web/src/cards/` and separately testable ranking, status and time functions in `shared/`. Include shared modules in both Docker build stages.

| Route | Contract |
| --- | --- |
| `GET /api/overview` | Owner-safe normalized cards, list revision, clock and source ages |
| `GET /api/tv` | Minimal allowlisted TV fields only, no owner bootstrap |
| `GET /api/history?days=7` | Bounded aggregate availability and incident periods |
| `GET /api/list`, `PUT /api/list/:id` | Conditional reads, idempotent add, update, completion or archive |
| `GET /api/settings`, `PATCH /api/settings` | Redacted settings and revisioned layout, link and schedule edits |
| `POST /api/sources/:id/refresh` | Coalesced refresh of configured ID, respecting cooldown |
| `GET /api/export`, `POST /api/import` | Versioned restore of dashboard-owned state, no credentials or provider caches |

## 7. Build order and acceptance

- [ ] **Launchable first evening.** Create the working container, empty-state setup, one real configurable shortcut, a persistent list and second-browser sync. Refresh both browsers, restart the server and verify the checked item stays checked.
- [ ] **Useful without internet.** Add provider registry, health history, desktop and TV. Simulate a slow service, 401, invalid JSON, failure twice, recovery and an unconfigured link. On four attempts with three successes display 75% observed availability. Mark gaps separately.
- [ ] **Morning decisions.** Add weather and SL as optional sources with deterministic clocks. Test the 07:34 example, a cancelled train, stale feed, midnight, missing weather and one request per source despite multiple clients.
- [ ] **Private data.** Implement the summary consumer using the exact fixture. Verify disabled, stale, unauthorized and malformed responses. Assert that owner values never appear in TV network responses, rendered markup or local storage.
- [ ] **Ready for DSM.** Run the checks below. Capture 390 px, desktop and full-HD TV layouts. Leave a sample config showing how to connect an app using placeholders only.

**Later experiments.** Add household calendar summaries with explicit sharing, a board-game evening view and weekly comparisons of local metrics. Keep TV interaction optional. The first release is complete when opening the dashboard changes a real decision and every shortcut still works with the internet disconnected.

## 8. NAS implementation and handoff

### Follow the existing platform

- Target Synology DS923+, DSM 7.1.1-42962 Update 9, Docker package 20.10.3, `linux/amd64`, Compose v1.28.5. Read the actual parent port registry and reserve the next free host port. Use different ports for different apps. If unavailable, make `HOST_PORT` configurable and flag the NAS value as unverified. Keep internal port 8080.
- Use `node:22-alpine` with Node 22.13 or later within 22, Express 4 ES modules, `node:sqlite`, Vue 3, Vite, plain CSS and SVG charts. Build the client separately with lockfiles and `npm ci`. Serve the bundle and API in one container with `tzdata`, `TZ=Europe/Stockholm`, `NODE_ENV=production`, `DATA_DIR=/data`. Store instants in UTC. Use Swedish copy and `sv-SE` formatting.
- Use hash routes, mobile tabs below 760 px, safe-area padding, a web manifest and Apple touch icons. Debounce ordinary settings edits per entity, flush on visibility change and page hide, and persist deliberate actions immediately. Preserve in-progress input on a network error. Keep calculation modules pure and exercise them with Node tests.
- Provide public `GET /api/health` returning only `{"ok":true}` and a BusyBox wget health check at `http://127.0.0.1:8080/api/health`. Follow HusKassan’s optional `APP_PASSWORD` Basic auth with timing-safe comparison. Honour the specific route restrictions above. Keep the app LAN-only, recommend trusted HTTPS through DSM reverse proxy for sensitive use and avoid router port forwarding. Keep secrets server-side. Validate mutation origins and inputs. Serve JSON 404 for unmatched API routes before the SPA fallback. Close background workers, HTTP and SQLite on SIGTERM.
- Keep durable state in `/data/home-dashboard.db`. Use SQLite WAL, bound parameters, foreign keys, transactional append-only migrations and `PRAGMA user_version`. Before upgrading an existing schema use `VACUUM INTO` outside the transaction to create a timestamped pre-migration snapshot. Abort the upgrade if backup fails. Take snapshots on startup and every 24 hours into `/data/backups`. Keep 30 rotating snapshots separately from pre-migration and pre-restore copies.
- Validate a versioned JSON restore before writing, back up first and restore atomically with workers paused. Test on a fresh database. Omit secrets and temporary caches. Exclude data, credentials, test exports, DB sidecars, logs, images and private fixtures from Git and build context. Keep `.env.example` tracked.

### Repository and packaging

Create `AGENTS.md`, `README.md`, `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.env.example`, `.gitignore`, `build-image.ps1` and `.github/workflows/docker-image.yml` from the NAS playbook. Document every environment setting and the corresponding DSM wizard field. Use Compose `version: "3.8"`, `restart: unless-stopped`, host port mapped to 8080 and `${DATA_PATH:-./data}:/data`. Avoid newer Compose-only keys.

Build a classic Docker tar on the PC. The script must fail on errors and use this command from the project root.

```powershell
docker buildx build --platform linux/amd64 --provenance=false --sbom=false --tag home-dashboard:latest --output "type=docker,dest=home-dashboard-image.tar" .
```

Adapt HusKassan’s CI workflow for main, pull requests and manual runs. Check supported action versions. Smoke-test the actual loaded tar with a temporary mount, check health and root, exercise a real write, verify the DB, and upload the raw tar. Follow the playbook’s non-PR GHCR policy. Leave publication to the owner.

### DSM installation and updates for README

1. On the workstation run `powershell -ExecutionPolicy Bypass -File ./build-image.ps1` or obtain the CI artifact. In File Station create `docker/home-dashboard/data`.
2. In **Docker → Image → Add → Add From File** import `home-dashboard-image.tar`. Launch `home-dashboard:latest`, select bridge networking, name it `home-dashboard`, enable auto-restart, add the environment settings, map the reserved host TCP port to 8080 and mount `docker/home-dashboard/data` read/write at `/data`.
3. Check `http://<NAS-IP>:<HOST_PORT>/api/health`, then open the root and save a synthetic record. Restart and confirm persistence before using personal data. Include the data folder in a separate backup such as Hyper Backup. Document optional SSH deployment from the app directory with `sudo docker-compose up -d --build`.
4. Before updating, retain the previous tar and verify a current snapshot. Import the new tar under the same tag. Stop the container, verify the mount, choose **Action → Reset** (or **Clear**) and start. Check the version, existing data and a new write. Preserve the mounted folder throughout.
5. On rollback stop the app and preserve the failed state. Use the previous image against the upgraded copy only after compatibility testing. Otherwise restore a consistent pre-upgrade snapshot as `home-dashboard.db` in a fresh data folder without stale WAL or SHM files. Mount it with the previous image and verify. Explain any loss of changes after the snapshot.

### Release gate

- [ ] Run clean installs, server tests, a production web build and a local smoke test against a temporary data folder. Use PowerShell `Invoke-RestMethod` for success, 400, 404, 409, export and restore. Check password-protected owner requests give 401 without auth, 200 with valid auth, and health remains public.
- [ ] Test real input, accessibility, browser reload and error states on desktop and at 390 px. Use synthetic data for screenshots. Identify any real-device checks still pending.
- [ ] Verify healthy `docker compose up -d --build`, a real write and persistence across down/up. Validate using `docker/compose:1.28.5 config`, lint CI with actionlint and test the actual tar in a disposable `docker:20.10.3-dind` daemon per SYNOLOGY.md.
- [ ] For an upgrade, seed the previous release, upgrade on the same temporary folder, verify data and the pre-migration snapshot, then test the previous version reading and writing again. On a first release use a prior-schema fixture if available and report untested rollback honestly.
- [ ] Clean up only test resources. Hand over URL, selected port, run commands, checks passed, pending checks, required settings and DSM instructions. Do not commit.
