# HusHem

**Hemma** is the Swedish, LAN-only HomeDashboard for DSM 7.1. Open [installation and local commands](HomeDashboard/README.md) or follow the [slice checklist and evidence](HomeDashboard/CHECKLIST.md). The application and its two npm locks live entirely under `HomeDashboard/`. The GitHub workflow belongs at the repository root.

The proposed URL is `http://<NAS-IP>:8094/#/idag`. Port 8094 is configurable and unverified on the NAS. All integrations start off. The launcher and shopping list work without internet.

## Start here

1. Follow the [DSM 7.1 Docker instructions](HomeDashboard/README.md#install-on-the-ds923-with-dsm-711-and-docker-20103) to import `HomeDashboard/home-dashboard-image.tar`, map TCP 8094 to 8080 and mount `docker/home-dashboard/data` at `/data`.
2. Verify `/api/health`, add a synthetic item, restart and check that it persists. Give the household a name in **Inställningar**.
3. Use **Appar → Lägg till app**. Choose HusKassan (8090), Tärningskollen (8091), Jellyfin (8096), HusGym (8093) or **Egen app**. Check the browser URL including the intended route. Probes and external providers are optional and configured separately.

See the [environment template](HomeDashboard/.env.example), [tested commands](HomeDashboard/README.md#reproduce-verification) and [remaining real-device checks](HomeDashboard/CHECKLIST.md). Synthetic screenshots and the generated tar are local, Git-ignored outputs. The hosted workflow publishes on main pushes and manual runs. Leave it untriggered until publication is intended.
