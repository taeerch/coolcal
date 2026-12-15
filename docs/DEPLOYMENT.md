# Deployment

- **Live app:** https://coolcal.taeerc.workers.dev
- **Host:** Cloudflare Workers static assets (DL-47). There is no server code: Cloudflare serves the files in `dist/`.
- **Source:** https://github.com/taeerch/coolcal, branch `main`.

## How a change reaches the phone

1. A commit is pushed to `main`, after the owner approves it (AGENTS.md).
2. **GitHub Actions** ([ci.yml](../.github/workflows/ci.yml)) runs lint, type check, format check, tests with coverage, build, the bundle-size budget, `npm audit` on runtime dependencies, and a gitleaks scan of the full history.
3. **Cloudflare Workers Builds** runs `npm clean-install`, `npm run build` and `npx wrangler deploy` (configuration in [wrangler.jsonc](../wrangler.jsonc); build variable `NODE_VERSION=24`).
4. The next time the app is opened online, the service worker finds the new version and the app shows an "update available" banner. Tapping it reloads into the new version.

Cloudflare deploys independently of GitHub Actions. A commit that fails CI may still be deployed, so CI must be green before a change is pushed (run `npm run check` locally first).

## Security headers

`public/_headers` is copied to `dist/` and applied by Cloudflare to every response: CSP, HSTS, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP. `/sw.js` is served with `Cache-Control: no-cache` so updates are found. Details: [THREAT_MODEL §5](THREAT_MODEL.md).

To check after a deploy:

```sh
curl -sI https://coolcal.taeerc.workers.dev/ | grep -i -E "content-security|strict-transport"
```

## Cloudflare project settings (dashboard)

| Setting | Value |
|---|---|
| Project type | Worker, connected to `taeerch/coolcal` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Root directory | `/` |
| Build variable | `NODE_VERSION` = `24` (plain text, not secret) |
| Preview builds, Cloudflare Access, Web Analytics | off |

## GitHub repository settings

- Secret scanning and push protection: on.
- CodeQL: default setup.

## Recovery

- **Bad deploy:** in the Cloudflare dashboard, Deployments → pick the previous version → Rollback. Or revert the commit and push.
- **Broken service worker on the phone** (the app does not open or does not update): fix it and deploy. The browser re-checks `/sw.js` (served `no-cache`) whenever the app is opened online, so the fix arrives on the next online launch (the DL-25 lesson). As a last resort, delete the Home Screen icon and add it again. **This deletes the app's local data, so restore from a backup afterwards** (backups arrive with the MVP, ADR 0008).
- **User data never lives on Cloudflare.** A host outage only blocks updates; the installed app keeps working offline.

## Verified on 2026-12-14

- Headers present on `/`, `/history`, `/sw.js`, `/manifest.webmanifest`.
- Headless Edge: service worker installs; all four tabs open offline; no console or CSP errors; the precached `index.html` is not a redirect copy (DL-25).
- Owner's iPhone: added to the Home Screen; opens full screen; tabs work.
