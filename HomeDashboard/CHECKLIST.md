# Verification log

## Interaction plan

The first glance answers “what next?” A wide illustrated panel anchors a warm, three-column desktop grid. One high-contrast action, quiet status text and distinct app glyphs keep the list and shortcuts easy to scan. Use the same hierarchy in a single column on phones, with thumb-level navigation and a compact shortcut strip. During a commute the train time comes first. At other times emphasize shopping or a walk. Keep the TV spacious and read-only with a separate response.

## Ordered slices

- [x] 1. Launch, setup, links, shopping and second-browser persistence
- [x] 2. Local health, history, layouts and TV
- [x] 3. SL and weather
- [x] 4. Owner summary and TV isolation
- [x] 5. Packaging, restore and release checks

The working tree initially held three guides and a heading. No parent AGENTS.md or prior dashboard release was present. Read-only inspection verified public GET /api/health with {ok:true} in HusKassan/server/src/index.js and HusGym/HomeGym/server/src/app.js. No sibling modules, mounts or data are used.

### Slice 1

Node 22.24.0, separate npm installs and web build passed. Both first.test.js cases passed, covering competing checks, replay, stale draft, ETag, origin, bad URLs and archival. npm run journey (web) typed into two isolated Chrome contexts at 1440 and 390, saved a /#/tv link, observed the check on both, reloaded both and restarted Express. Docker build and restart preserved done=true and revision 1. Docker reassigned its random host port on restart, so the second probe read the new mapping.

### Slice 2

Four Node tests passed with loopback HTTP fixtures. Proved timeout (3 s), 401, redirect, malformed JSON, wrong shape, unreachable, degradation, second failure, recovery, missing minutes and four samples with three OK. Chrome rendered 75 % and gaps, opened the approved TV status, and saved and reloaded a pinned card. See evidence/history.png.

### Slice 3

Seven Node tests passed with injected 07:31 Stockholm and simulated HTTP responses. The first reachable train was 07:42 with leave time 07:34. Covered cancellation, timetable fallback, stale at 120 s, midnight, DST fold/gap, missing values, 429 and coalescing. A browser check initially failed because only the server clock was fixed. Freezing the browser clock too verified the exact minute and six-slot expansion on desktop and phone. No live provider or household calls.

### Slice 4

Ten tests passed. Exact v1 fixture, invalid path/field/count/source/time, missing owner auth, disabled, stale successful repoll and 401 covered. Headless Chrome verified the exact owner review URL without opening the producer. TV loaded only /api/tv for API data, no owner values in response, body, localStorage or sessionStorage. No scrolling at 1920 × 1080.

### Slice 5

- [x] Windows Node 22.24.0 and Linux node:22-alpine each passed all 13 Node tests. Clean npm ci for server and web, production Vue build and runtime npm audits passed. The clean build caught a formatter change to Vue expressions. Named handlers fixed it and both production builds passed.
- [x] PowerShell 7 scripts/api-smoke.ps1 passed on a new temporary directory. Checked public health, 401/200 owner access, 400, JSON 404, stale 409, PATCH, PUT, export, rejected bad import and restored a completed item. A long sandbox temp path initially failed during SQLite backup. A normal Windows temp folder passed.
- [x] Verified keyboard entry, quantity and category, simulated failed saves, retry, reload, archive and restore, local stop search and settings in Chrome. axe-core WCAG 2.0/2.1 A/AA rule scans passed on Today, List, Settings and TV. The refresh button accessible name was corrected after the first scan.
- [x] docker/compose:1.28.5 config expanded 8094 → 8080 and the /data bind. actionlint passed. The modern Compose warning about version 3.8 is expected. Both builds reported healthy and the check survived down/up in a temporary directory on local port 18094.
- [x] build-image.ps1 produced a classic linux/amd64 tar, 63,157,248 bytes, SHA256 `E941F441CB211E986A02A4C96E615533AA7906845D09A104520F051FA9A54654`. Loaded that exact file in docker:20.10.3-dind. Health, root, database presence, real write and restart passed. Docker Desktop 29.8.1 separately loaded it and served an empty install on loopback 8094 with HTTP 200 and a real write.
- [x] Synthetic v1 database fixture and the actual slice-1 image both upgraded to v2 with preserved state. Verified the pre-v2 snapshot, integrity, daily rotation and abort-on-failure. The early image correctly refused the newer schema. Mounted the restored snapshot in a clean volume and successfully read and wrote with that earlier image. A released predecessor does not exist.
- [x] GitHub action releases checked against [checkout](https://github.com/actions/checkout/releases/latest), [upload-artifact](https://github.com/actions/upload-artifact/releases/latest), [setup-buildx](https://github.com/docker/setup-buildx-action/releases/latest), [metadata](https://github.com/docker/metadata-action/releases/latest), [build-push](https://github.com/docker/build-push-action/releases/latest) and [login](https://github.com/docker/login-action/releases/latest). No GitHub run or registry publication performed.

- [x] Removed the local test images, containers, networks, volumes, portable build tools and temporary databases. Returned Docker Desktop to its original stopped state after checking there were no running containers. The tested tar and local screenshots remain.

## CI smoke test follow-up

- [x] Executed the workflow's Bash smoke step against the local DSM tar in Docker Desktop. Both startup and restart passed, including root, write, SQLite file and persisted list checks. Repeated with a temporary curl wrapper returning exit 56 on the first health request after each start. Both retries succeeded. Actionlint passed. The hosted runner remains unverified.

## Local screenshots

Synthetic PNGs are intentionally ignored by Git. Run the journey from the README to reproduce them.

[First launch](evidence/welcome.png) · [Desktop 1440 × 1000](evidence/desktop.png) · [Phone 390 × 844](evidence/phone.png) · [TV 1920 × 1080](evidence/tv.png) · [History](evidence/history.png) · [Failed request](evidence/retry-390.png) · [Local-only phone](evidence/local-phone.png)

## Still requires the owner’s devices

- [ ] DS923+ port availability, DSM wizard import, bind permissions, auto-restart, DNS, clock, certificate and reverse proxy, real Hyper Backup recovery.
- [ ] Actual iOS and Android keyboards, touch targets, safe areas, add-to-home-screen icons, app switching, scroll restoration and wake after sleep. Test a real screen reader. Check TV browser overscan, dim mode and remote control.
- [ ] Verify reachable internal IPs and actual app deep links, including the Tärningskollen spectator route. Disconnect WAN while keeping Wi-Fi and LAN up. Validate SL site, direction, cancellations and timing and Open-Meteo data only after opting in. Verify a real read-only summary producer if installed.
- [ ] Future upgrade and rollback between two released versions and a hosted CI run by the owner.
