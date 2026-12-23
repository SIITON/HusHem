# Hemma

A Swedish launcher and shared shopping list for a trusted home LAN. Start at `#/idag`, choose a household name and add links under **Inställningar → Appar**. Nothing is preloaded. Choose **Egen app** to add future services, including a complete deep link. Your browser follows these links directly.

Run from this directory with Node 22.13+ in the 22 line and npm.

```powershell
npm ci --prefix server
npm ci --prefix web
npm run build --prefix web
npm test --prefix server
$env:DATA_DIR = Join-Path $env:TEMP ("hemma-" + [guid]::NewGuid())
$env:PORT = "8094"
npm start --prefix server
```

Open [localhost](http://127.0.0.1:8094/#/idag). Keep DATA_DIR unchanged across restarts. See [checklist](CHECKLIST.md).

## Local use

Choose **Mall** to fill in the current host with HusKassan 8090, Tärningskollen 8091, Jellyfin 8096 or HusGym 8093. Check scheme, host, port and path before saving. For the dice spectator page paste the verified full route. ChessAnalyzer has no assumed port. Links support HTTP(S) without credentials. Never include a token in a link.

Enter adds an item. Use sliders for quantity and category, then **Lista** to edit or archive. Other visible screens poll every five seconds. A failed operation stays on screen for retry, so resolve it before leaving. Run `npm run journey --prefix web` with Google Chrome installed for the synthetic two-browser check.

## Status and TV

Set HUSKASSAN_INTERNAL_ORIGIN or HUSGYM_INTERNAL_ORIGIN to an exact reachable IP-based HTTP(S) origin. Enable **Kontrollera status** in settings and optionally **Visa på TV**. The server checks only /api/health for the exact JSON object {"ok":true}. A first failure is a warning, two are unavailable. History covers observed checks, with missing time shown separately. No probing is done for a shortcut alone. Use **Ordna kort** to reorder, hide, pin or reset per view. The TV link is `/#/tv`. Anyone with the shared password can switch to owner views. Use a trusted device only.

## Optional morning cards

Under **Inställningar**, register and accept the [Trafiklab SL licence](https://www.trafiklab.se/api/other-apis/sl/licence/) before fetching sites. Search locally, select a stop and enter the exact line and direction (or direction code), walk, buffer and schedule. No API key. [SL Transport](https://www.trafiklab.se/api/other-apis/sl/transport/) receives the site ID. Visible active cards share a minute cache. At 120 s without an update the advice disappears. Offset-free repeated hours use the earlier instant. Confirm unusual journeys with SL.

For private non-commercial use only, enter two-decimal coordinates and choose **Aktivera väder**. They leave the LAN every 30 minutes under [Open-Meteo terms](https://open-meteo.com/en/terms). Hemma calculates the suggestion locally using [hourly forecasts](https://open-meteo.com/en/docs), marks old data after an hour and removes suggestions after two. Enable TV display for each source separately. No location tracking or provider data in backups.

## Private summary

Optional ChessAnalyzer v1 requires APP_PASSWORD plus all three CHESS_* settings. Provide a dedicated read-only token. Choose **Visa privat schacksammanfattning** after configuring the container. Only the registered /#/review action on the configured browser origin is accepted. A shortcut also works independently. Owner metrics keep the producer timestamp and are marked old after one hour. The eye hides personal cards temporarily. It is a display control, and TV mode is also for trusted devices only.

## Install on the DS923+ with DSM 7.1.1 and Docker 20.10.3

1. Confirm TCP 8094 is unused under **Docker → Container**. It is the proposed next port because 8090, 8091, 8092, 8093 and 8096 are assigned locally. No parent registry or NAS access was available. If occupied, choose a free port, change the wizard's local port and substitute it in every URL.
2. On the PC, start Docker Desktop in Linux container mode. From `HomeDashboard/` run `powershell -ExecutionPolicy Bypass -File ./build-image.ps1`. The output is a classic amd64 `home-dashboard-image.tar` for DSM. Alternatively obtain the raw tar artifact from a trusted CI run. Retain the previous tar separately.
3. In **File Station** create `docker/home-dashboard/data` on volume 1. In **Docker → Image → Add → Add From File**, choose the tar. Select **home-dashboard:latest → Launch**.
4. Choose **bridge** networking. In **General Settings** enter **home-dashboard**, check **Enable auto-restart**, leave privileged mode off. In **Advanced Settings → Environment** enter only the relevant values from the table. Empty optional values may be omitted.
5. Under **Port Settings** set **Local Port 8094**, **Container Port 8080**, **TCP**. Under **Volume Settings → Add Folder** choose **docker/home-dashboard/data**, mount path **/data**, read/write. Keep the read-only box clear. Apply, review and start.
6. Visit `http://<NAS-IP>:8094/api/health` and expect `{"ok":true}`. Open `http://<NAS-IP>:8094/#/idag`. If prompted, use any username and your shared password. Confirm **Inställningar** shows version 1.0.0. Enter a synthetic list item and check it. Under **Docker → Container**, stop and start **home-dashboard**. Refresh from two browsers and verify the check persists before entering personal data.
7. Add **docker/home-dashboard/data** to **Hyper Backup** with a separate backup destination. Reserve the NAS address in DHCP. Stay on the LAN, with no router port forwarding. For sensitive use, enable a trusted certificate under **Control Panel → Security → Certificate**, then **Login Portal → Advanced → Reverse Proxy → Create**. Use an HTTPS source at your internal hostname on TCP 443 and an HTTP destination at localhost on TCP 8094. Set APP_ORIGIN to the exact HTTPS origin. Use that address in browsers. Basic authentication over plain HTTP does not encrypt credentials.
8. To verify an enabled internal connection, use the running container's **Details → Terminal → Create** with `/bin/sh` and run `wget -qO- "$HUSKASSAN_INTERNAL_ORIGIN/api/health"` or `wget -qO- "$HUSGYM_INTERNAL_ORIGIN/api/health"`. Expect only `{"ok":true}`. Use a reachable NAS IP and mapped port, since localhost inside this container is Hemma itself. No dependency on sibling DNS names, Docker socket or other apps' files.

### Configuration map

The Docker wizard does not load .env. Compose uses a private .env next to docker-compose.yml. Copy [.env.example](.env.example) only when configuring Compose. Leave values empty until ready. Values in angle brackets are placeholders.

| Variable | DSM field | Value |
| --- | --- | --- |
| HOST_PORT | Port Settings → Local Port | 8094 proposed, mapped to 8080 TCP |
| DATA_PATH | Volume Settings → Add Folder | docker/home-dashboard/data → /data read/write. Compose defaults to ./data |
| TZ | Environment | Europe/Stockholm |
| NODE_ENV | Environment, image default | production |
| PORT | Environment, image default | 8080, keep fixed for health checks |
| DATA_DIR | Environment, image default | /data |
| APP_PASSWORD | Environment | Optional strong shared password. Required for private integrations. All signed-in clients are owners |
| APP_ORIGIN | Environment | Empty for direct HTTP. Behind DSM set the exact public origin, e.g. https://hemma.example.invalid without path or trailing slash |
| HUSKASSAN_INTERNAL_ORIGIN | Environment | Optional `http://<NAS-IP>:8090` |
| HUSGYM_INTERNAL_ORIGIN | Environment | Optional `http://<NAS-IP>:8093` |
| CHESS_INTERNAL_ORIGIN | Environment | Optional `https://<PRODUCER-IP>:<PORT>` with a trusted certificate for that IP |
| CHESS_SUMMARY_TOKEN | Environment | Dedicated read-only bearer value, without the Bearer prefix |
| CHESS_BROWSER_URL | Environment | Browser-facing HTTP(S) URL, e.g. https://chess.example.invalid/ |

Internal origins must be canonical IPv4 origins with no credentials, query, path or fragment. Do not include an explicit default port. Configuring a probe requires both its environment variable and the corresponding toggle. To add a link without a probe, open **Inställningar → Appar → Mall → Egen app**, enter the name and browser URL, and choose **Lägg till app**. Test from each client, including any hash route. No container rebuild is needed.

### Optional SSH installation

Choose one deployment method. If using SSH, enable it under **Control Panel → Terminal & SNMP**, copy the contents of HomeDashboard into /volume1/docker/home-dashboard and run the following there. Create .env only on first installation. Preserve any existing file.

```sh
cd /volume1/docker/home-dashboard
sudo cp -n .env.example .env
sudo chmod 600 .env
sudo vi .env
sudo docker-compose up -d --build
```

### Update, recovery and rollback

1. Keep the previous image tar and verify a current SQLite snapshot in `/volume1/docker/home-dashboard/data/backups`. Preserve the mounted folder and settings. The server uses WAL at `/data/home-dashboard.db`, startup and 24-hour VACUUM INTO snapshots, and retains 30 rotating copies. Pre-migration and pre-restore files are separate. A failed safety copy aborts the operation.
2. Import the new tar under the same tag. In **Docker → Container** stop **home-dashboard**, recheck the /data mapping, choose **Action → Reset** (called **Clear** on some versions) and start it. Verify health, version, existing list and links. Add a synthetic item and restart again.
3. On failure stop the container and keep the failed folder intact. Reuse an upgraded copy with the previous image only if compatibility has been proven. Otherwise, copy the appropriate pre-upgrade snapshot to a **new empty folder** as `home-dashboard.db`. Do not copy stale -wal or -shm files. Import the previous tar, select the previous image and mount that fresh folder at /data. Check health, existing items and a new write. Changes after the snapshot will be absent. Reconcile them from the preserved state before resuming household use.
4. For a portable restore, use **Inställningar → Säkerhetskopia → Hämta export**. Store the JSON securely. It includes links, list, configuration including coordinates, and allowed health history. It omits passwords, tokens and provider caches. Set the destination's environment first. Close other editors. Choose the file, select **Återställ från fil** and confirm replacement. The server validates version 1, pauses workers, takes a safety copy and replaces the state transactionally. Refresh all browsers. The JSON request limit is 16 MB. For larger transfers use a consistent SQLite snapshot.

### Reproduce verification

From this directory, run the clean installs, build and tests above. Use PowerShell 7, Chrome and an isolated local Docker Desktop engine for the following checks. The browser test uses Chrome's headless channel with temporary profiles, a temporary SQLite directory and synthetic responses. The legacy test uses a privileged, network-isolated disposable Linux daemon with the tar mounted read-only. Never run this against the NAS.

```powershell
pwsh -NoProfile -File ./scripts/api-smoke.ps1
npm run journey --prefix web
docker run --rm -v "${PWD}:/repo:ro" -w /repo docker/compose:1.28.5 config
docker run --rm -v "${PWD}\..\.github:/repo/.github:ro" -w /repo rhysd/actionlint:latest -color=false .github/workflows/docker-image.yml
pwsh -NoProfile -File ./scripts/docker-smoke.ps1
powershell -ExecutionPolicy Bypass -File ./build-image.ps1
pwsh -NoProfile -File ./scripts/docker-smoke.ps1 -Legacy
```

The Compose test needs a clean local image/container name and port 18094. It uses a temporary mount and checks a write across down/up. The workflow at the repository root runs on main pushes, pull requests to main and manual dispatch. Successful non-PR runs publish latest and a short SHA tag to GHCR. Only trigger those when ready to publish. The raw artifact lasts 7 days for PRs and 30 otherwise.

The CI smoke step polls public health after launch and restart for up to 30 attempts each. If the check fails, the workflow prints container state and the last 100 log lines before cleanup. Check these diagnostics for startup failures.

## Preview the built tar locally

On a clean workstation with Docker Desktop running, these commands use a disposable anonymous volume. Check the image tag and local port are free first. The same tag replaces any local image reference of that name.

```powershell
docker load -i ./home-dashboard-image.tar
$id = docker run --rm -d -p 127.0.0.1:8094:8080 home-dashboard:latest
# Once started, visit http://127.0.0.1:8094/#/idag
Invoke-RestMethod http://127.0.0.1:8094/api/health
# After testing, remove the disposable instance and its temporary state
docker stop $id
```

[Verification log, screenshots and real-device checklist](CHECKLIST.md)
