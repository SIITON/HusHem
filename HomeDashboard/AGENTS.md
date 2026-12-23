# Hemma

Work inside HomeDashboard, with CI under the repository root. Read ../docs/HOME-DASHBOARD.md, ../docs/SYNOLOGY.md, ../docs/NEW-CONTAINER.md and CHECKLIST.md. Keep the README and test evidence current. Only synthetic tests and disposable mounts. Never query sibling databases or auto-probe a browser URL.

Port registry from the supplied mapping and the local RuneLedger guide. HusKassan 8090, Tärningskollen 8091, RuneLedger 8092, HusGym 8093, Hemma 8094 → 8080 (provisional), Jellyfin 8096. No parent registry was available.

Use Node 22 Alpine, Express 4, Vue 3, Vite, Swedish UI, Stockholm wall clock and UTC instants. Keep shared rules pure. Append migrations only, test backup and restore, keep secrets server-side. Run the README checks before release. Leave commit, publication and deployment to the owner.
