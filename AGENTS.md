# Ad Astra // Release & Branch Policy

This repository uses a two-channel release model managed via `packages/deployer/release_sync.py`:

## 1. Beta Channel (`beta` branch — Default for All Upcoming Updates)
- All subsequent updates **must ship as Beta pre-releases first** (`Beta 1.0.x` or `1.x.x`) on the `beta` branch.
- Command:
  ```bash
  python packages/deployer/release_sync.py --channel beta --bump patch --build --push
  ```
- Behavior:
  - Bumps patch version (`1.0.0` -> `1.0.1`, `1.0.2`, ...).
  - Commits and pushes to the **`beta`** branch only (leaves `main` untouched).
  - Publishes GitHub Pre-release **`v1.0.x-beta`** (`prerelease: true`, `make_latest: "false"`) with `ad-astra-runtime-v1.0.x.json.gz`, `ad-astra-manifest.json`, and `ad-astra-studio.tar.gz`, leaving the official `Latest` release undisturbed.

## 2. Official Stable Channel (`main` branch — Explicit User Confirmation Only)
- Promote accumulated `beta` changes to an official minor release (`1.1.0`, `1.2.0`, `1.x.0`) on `main` **only after the user explicitly confirms**:
  ```bash
  python packages/deployer/release_sync.py --channel stable --bump minor --build --push
  ```
- Behavior:
  - Bumps minor version (`1.0.x` -> `1.1.0`, `1.2.0`, ...).
  - Pushes to **`main`**, creates/updates official GitHub Release **`v1.x.0`** (`prerelease: false`, `make_latest: "true"`), and fast-forwards/syncs **`beta`** to the new stable HEAD for the next `Beta 1.x.1` cycle.
