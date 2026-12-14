# Phase 2 Spike (a): Storage on the Owner's iPhone

- **Date:** 2026-12-14 (day 0). Durability re-checks planned on day 3–4 and day 7.
- **Device:** owner's iPhone, Safari 27.2 (the user agent's iOS version is frozen by Apple, so the exact iOS version is not reported), opened as a **Home Screen app** (standalone = true).
- **Data:** synthetic only. Spike page in `spikes/site` (git-ignored), hosted on Cloudflare Pages.

## Results (verified on the device)

| Check | Result |
|---|---|
| `storage.persisted()` before asking | `false` |
| `storage.persist()` | **`true`**; afterwards `persisted()` = `true` (granted with no prompt) |
| Storage quota reported | ~41 GB (usage 2.1 MB) |
| IndexedDB (Dexie 4.4.7) | Works. Write 1,000 rows in one transaction: **77 ms**; query one day: **2.0 ms** |
| SQLite-WASM 3.55.0 on OPFS (`opfs-sahpool` VFS, in a worker) | Works. Write 1,000 rows: **51 ms**; query one day: **6.0 ms** |
| Offline service worker on Cloudflare Pages | Works after the DL-25 fix |

For comparison, on the PC (headless Edge): IndexedDB 111 ms / 1.5 ms, SQLite 56 ms / 1.7 ms.

## Interpretation
1. **Persistent storage is granted on the iPhone when the app runs from the Home Screen.** This means the system should not evict the data under storage pressure. It does **not** protect against the user deleting the app or clearing website data, so backups stay essential (DL-4, DL-5).
2. `persisted()` starts as `false`, so **the app must call `persist()` itself** (on first run).
3. **Both storage technologies work and are fast enough.** A year of diary entries is a few thousand rows; the differences measured (tens of ms for 1,000 rows) are not noticeable to the user.
4. **Choice: IndexedDB (Dexie).** It needs no 0.9 MB WASM file and no worker, it has the longest track record on Safari, and it was already the plan. SQLite stays a possible future adapter behind the repository port (DL-14).

## Still open
- **Durability over time:** the visit counters must keep growing, with the 1,000 rows still present, on day 3–4 and day 7. ADR 0002 moves to *Accepted* after that.
