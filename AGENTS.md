# Ad Astra // Release, Delegation & Branch Policy

## 0. Highest-Priority Permanent Delegation Policy (Never Delete — All Projects)
- **30/70 Collaborative Role Split**: All engineering tasks are directed by the user and executed under a **~30% Antigravity (Gemini) / ~70% `gpt-6.3-astra` (`providerInstanceId: "codex"`, `reasoningEffort: "medium"`)** split:
  - **Antigravity / Gemini (~30%)**: Requirement structuring & professional Prompt Engineering, design/architecture/visual research, light-to-medium scoped edits (copy, i18n, CSS polish, docs/config, minor cleanup fixes), visual QA & verification orchestration, and concise reporting back to the user.
  - **`gpt-6.3-astra` (~70%)**: Core heavy engineering, underlying engines/parsers/shaders/motion systems, multi-file refactors, deep debugging, and full automated build & test suites. Never silently switch or downgrade models, and do not take over core heavy engineering belonging to `gpt-6.3-astra`.
- **Sub-Agent Authorization**: **`gpt-6.3-astra`** is permanently authorized to delegate bounded sub-tasks to **OpenCode DeepSeek** (`providerInstanceId: "opencode"`, `model: "superapi/deepseek-flash"`).
- **Post-GPT Review**: After **`gpt-6.3-astra`** finishes **project code changes**, delegate an independent review pass to **OpenCode DeepSeek** (`providerInstanceId: "opencode"`, `model: "superapi/deepseek-flash"`, `role: "review"`) to check for regressions, edge cases, and verification completeness before reporting back to the user. **Strict Time Limit: Every DeepSeek review pass MUST be capped at <= 10 minutes** (instruct DeepSeek to focus on changed files, high-severity bugs/security/regressions without sprawling probes; if it exceeds 10 minutes, cancel and proceed). **Non-code tasks (README/docs, promo videos, copywriting, release sync) do NOT require DeepSeek review.**
- **Retry Policy**: On transient capacity or provider errors, retry infinitely directly on the **same existing child thread** (`t3_thread_send`) instead of spawning a new child agent, until the task completes.
- **Release & Branch Policy** below applies automatically after build & verification pass.

This repository uses a two-channel release model managed via `packages/deployer/release_sync.py`:

## 1. Beta Channel (`beta` branch — Default for All Upcoming Updates)
- **Automatic Beta Push by Gemini / Antigravity**: Whenever repository updates (implemented by Antigravity or delegated to Codex/GPT) pass build & verification, Antigravity automatically runs `python packages/deployer/release_sync.py --channel beta --build --push` to sync local assets and publish the `X.Y.Z.N` Beta pre-release without waiting for extra user confirmation.
- All subsequent updates **must ship as Beta pre-releases first** using the 4-segment **`X.Y.Z.N`** (`1.1.1.x`) format anchored to the current stable release on the `beta` branch (`1.1.1` -> `1.1.1.1`, `1.1.1.2`, ...; after future stable `1.1.2` / `1.2.0` -> `1.1.2.1` / `1.2.0.1`).
- Command:
  ```bash
  python packages/deployer/release_sync.py --channel beta --build --push
  ```
- Behavior:
  - Defaults to `--bump beta` (`1.1.1` -> `1.1.1.1`, `1.1.1.1` -> `1.1.1.2`, ...).
  - Writes valid SemVer `X.Y.Z-beta.N` (e.g. `1.1.1-beta.1`) into `package.json` for `npm` compatibility while stamping `X.Y.Z.N` (`1.1.1.x`) across Studio, overlay, plugin metadata, docs, and release bundles.
  - Commits and pushes to the **`beta`** branch only (leaves `main` untouched).
  - Publishes GitHub Pre-release **`v1.1.1.x-beta`** (`prerelease: true`, `make_latest: "false"`) with `ad-astra-runtime-v1.1.1.x.json.gz`, `ad-astra-manifest.json`, and `ad-astra-studio.tar.gz`, leaving the official `Latest` release undisturbed.

## 2. Official Stable Channel (`main` branch — Explicit User Confirmation Only)
- Promote accumulated `beta` changes (`1.1.1.x`) to an official stable release (`1.1.2` via `--bump patch`, or `1.2.0` via `--bump minor`) on `main` **only after the user explicitly confirms**:
  ```bash
  python packages/deployer/release_sync.py --channel stable --bump minor --build --push
  ```
- Behavior:
  - Bumps 3-segment stable version (`1.1.1.x` -> `1.1.2` with `--bump patch`, or `1.2.0` with `--bump minor`).
  - Pushes to **`main`**, creates/updates official GitHub Release **`v1.x.y`** (`prerelease: false`, `make_latest: "true"`), and fast-forwards/syncs **`beta`** to the new stable HEAD for the next `1.x.y.1` cycle.
