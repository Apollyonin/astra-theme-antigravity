<div align="center">

<sub>RHINE LAB　 /　 TRIMOUNT　 /　 FLIGHT CONTROL</sub>

# Ad Astra // LONE TRAIL v1.3.1.5

**A NASA-Punk aerospace cockpit and Rhine OS theme suite inspired by *Arknights: Lone Trail***  
Google Antigravity Desktop · 2.40.x / 2.41.x

[简体中文](./README.md) · **English**

[![Latest stable](https://img.shields.io/github/v/release/Apollyonin/astra-theme-antigravity?style=flat-square&label=Latest%20stable&color=b93a32)](https://github.com/Apollyonin/astra-theme-antigravity/releases/latest)
![Antigravity 2.40+ / 2.41+](https://img.shields.io/badge/Antigravity-2.40%2B%20%2F%202.41%2B-23272d?style=flat-square)
![Windows / macOS / Linux](https://img.shields.io/badge/Platform-Windows%20%2F%20macOS%20%2F%20Linux-41474d?style=flat-square)
![Lossless ASAR + MCP Studio](https://img.shields.io/badge/Architecture-Lossless%20ASAR%20%2B%20MCP%20Studio-b85422?style=flat-square)
[![MIT](https://img.shields.io/badge/License-MIT-485953?style=flat-square)](./LICENSE)

[Highlights](#highlights) · [Six phases](#six-phases) · [Quick start](#quick-start) · [Auto-injection and Studio](#auto-injection-and-studio) · [Release and signing](#release-and-signing) · [Ecosystem](#ecosystem) · [Author](#author) · [Acknowledgements](#acknowledgements)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/real-home-starfield.png">
  <source media="(prefers-color-scheme: light)" srcset="./docs/assets/real-home-lunar.png">
  <img src="./docs/assets/real-home-lunar.png" width="100%" alt="Antigravity new conversation screen · Ad Astra Lunar / Starfield">
</picture>

<sub>Captured in Antigravity · v2.41.1 + Ad Astra v1.3.0 · [Lunar](./docs/assets/real-home-lunar.png) · [Starfield](./docs/assets/real-home-starfield.png)</sub>

</div>

> **Before installing**　Ad Astra is an independent community project unaffiliated with Google or the creators of Arknights. Studio attempts to patch the local `app.asar` on startup. Save your work and review the [restore steps](#quick-start) first.

## Highlights

| Stock Antigravity | Ad Astra · Lunar |
| :---: | :---: |
| ![Stock Antigravity](./docs/assets/real-stock-antigravity.png) | ![Ad Astra · Lunar](./docs/assets/real-home-lunar.png) |

### v1.3.1 · One-click updates

After checking for updates, select **Update Now** in Studio. Studio checks the package hashes, backs up the installation and applies the update. Reload or restart Antigravity to use the new version.

### v1.3.0　/　Major milestone

| 01 · Identity check | 02 · System read | 03 · Welcome to Rhine OS |
| :---: | :---: | :---: |
| ![01 · Identity check](./docs/assets/real-boot-beat1.png) | ![02 · System read](./docs/assets/real-boot-beat2.png) | ![03 · Welcome to Rhine OS](./docs/assets/real-boot-beat3.png) |

The Astra splash brings back the classic Rhine OS three-beat sequence. An outlined Nasalization wordmark passes through refracting 2.5D glass plates before a Noto Serif SC epigraph settles into place. Static outlines and GPU-composited transitions help keep the sequence smooth at startup.

| Cockpit view | What changed |
| :--- | :--- |
| Orbital field | A transparent `#adastra-fx-canvas` draws live orbital paths over a drafting grid on `body::before`. Fine 24 px divisions and 144 px major lines frame the caliper marks. |
| New conversation | Borderless blueprint lettering reads “莱茵生命 · 孤星工作组”. A blinking `RL-OS://TRIMOUNT/TERMINAL > _` prompt sits above three dispatch cards numbered `[CMD // 01]` through `[CMD // 03]`. |
| Installation and updates | An external main-process script pairs with a pure Node ASAR v3 patcher. Studio offers one-click injection. A startup check displays a Rhine OS banner at the top of the window when the installed version falls below the mandatory Stable baseline. |
| Companion plugins | Choose which theme owns the home screen when both are active. AGY Capsule and Antigrative Dashboard telemetry bars follow their toggles and BYPASS state. |

<details>
<summary><strong>Five tiers of offline typography</strong> · From wordmarks to epigraphs</summary>

| Tier | Typeface and role |
| :--- | :--- |
| 01 Identity | Static Nasalization vector outlines preserve the boot mark’s spacing and silhouette |
| 02 Instruments | Bruno Ace SC, Audiowide, Saira, Tektur and JetBrains Mono bundled via `@fontsource` for headings, readouts and commands |
| 03 HUD | Custom AstraHUD fonts in WOFF2 (`wOF2`) format |
| 04 Interface | Noto Sans SC and Glow Sans SC for Chinese text and labels |
| 05 Epigraphs | Noto Serif SC for quotations and chapter titles |

</details>

[Release history](https://github.com/Apollyonin/astra-theme-antigravity/releases)

## Six phases

| Lunar | Starfield |
| :---: | :---: |
| ![Lunar](./docs/assets/real-home-lunar.png) | ![Starfield](./docs/assets/real-home-starfield.png) |

| Rhine | Stasis |
| :---: | :---: |
| ![Rhine](./docs/assets/real-preset-rhine.png) | ![Stasis](./docs/assets/real-preset-stasis.png) |

| Monochrome | Cathode |
| :---: | :---: |
| ![Monochrome](./docs/assets/real-preset-monochrome.png) | ![Cathode](./docs/assets/real-preset-cathode.png) |

In Studio, enable **Circadian Auto-Schedule** to select a day and night preset. Scheduling starts off. Once enabled, it defaults to **Lunar at 07:00 and Starfield at 19:00** local time. Both hours and presets are adjustable. The table uses short labels and colors from the [palette definitions](./packages/design-tokens/src/palettes.ts).

| Phase | Polarity | Base | Visual character | Suggested slot |
| :--- | :---: | :--- | :--- | :--- |
| **TRM-01 Lunar** | Light | `#F3F1E8` | Trimount Dome · warm ivory instruments with red ticks | Day default |
| **ORB-02 Starfield** | Dark | `#111317` | Lone Trail Void · deep charcoal with signal red | Night default |
| **RL-03 Rhine** | Light | `#F2ECDF` | Pioneer Survey · buff paper and orange annotations | Day |
| **ST-04 Stasis** | Dark | `#161615` | Energy Well · warm black panels and amber indicators | Night |
| **PR-05 Monochrome** | Light | `#F6F6F6` | Preserver Archive · grayscale 525i display | Day |
| **FR-06 Cathode** | Dark | `#131313` | Friston Terminal · pale phosphor on graphite | Night |

## Quick start

### Install from AGY Market without a terminal

1. Install and enable **Ad Astra Studio** (`ad-astra-studio`) in AGY Market. Open Studio in the sidebar.
2. Check the injection status. If pending, click **Inject ASAR**. If Studio requests an exit, save your work, quit Antigravity completely and reopen it after the swap finishes.
3. Switch phases and open a new conversation to check the home screen. For future updates, choose **Stable** or **Beta** in Studio, check for updates and install in one click. Restart when prompted.

> The [market manifest](./agy-market.json) currently lists Windows only. On macOS, Studio checks `/Applications/Antigravity.app/Contents`. On Linux or custom installations, set `ANTIGRAVITY_INSTALL_DIR` to a `.app`, a `Contents` directory, or a directory containing `Resources/app.asar`.
>
> **macOS read-only policy**: Ad Astra never writes into a signed `.app`; one-click injection reports a read-only state and clears staging jobs left by older betas. For the full theme, build and sign a copy in your home directory: first run `python packages/deployer/patch_asar.py --sync-assets` to install `overlay.js` / `overlay.css` and `deploy.json` under `~/.gemini/antigravity/ad-astra` (if you override `AD_ASTRA_HOME`, Studio and the mount module must use the same path), then `--dry-run`, then `python packages/deployer/macos_offline_build.py --source /Applications/Antigravity.app --dest "$HOME/Applications/Ad Astra Antigravity.app"`. The official app stays untouched; see [macOS read-only policy and offline signed copy](./docs/MACOS_OFFLINE_BUILD.md).
>
> Note: updating `ElectronAsarIntegrity` in `Info.plist` does not enable the corresponding Electron fuse — enforcement depends on the official build's fuse configuration. `--sign -` is an ad-hoc signature, not a Developer ID signature or notarization, so Gatekeeper may still block the copy. Real `codesign` and launch results must be verified on macOS; this repository does not claim a re-signed copy is guaranteed to launch. For palette/wallpaper-only needs, prefer Antigravity 2.42.0+’s official theme plugin (`~/.gemini/config/plugins`); it cannot express Ad Astra’s full CSS/JS overlay.

### Experimental: macOS runtime loader (no repack)

If you would rather not build a signed copy, `packages/deployer/runtime_loader/` offers a runtime path to the full theme: it leaves the `.app` untouched and installs no service. It starts your existing Antigravity through the host's own local debugging bridge (`--remote-debugging-port=0`) and injects the packaged `overlay.js` / `overlay.css` into the window it started itself. Stop the loader and the stock UI is back.

```sh
python packages/deployer/pack_runtime_loader.py
# writes release/ad-astra-runtime-loader-v<X.Y.Z.N>-beta-macos.zip
```

- Test package entry: the Beta pre-releases on [GitHub Releases](https://github.com/Apollyonin/astra-theme-antigravity/releases); replace `<X.Y.Z.N>` with the actual version in the examples below.
- Requires macOS 12+ and **Node.js 22+** (built-in `WebSocket`; nothing to `npm install`). Quit Antigravity with `Cmd+Q` first: if an instance is already running the loader exits without changing anything.
- Unzip and double-click `Ad Astra Runtime.command`. Injection only counts as successful when the Terminal prints `overlay <X.Y.Z.N> is active in the Antigravity window.` (the API exists *and* the `--astra-*` styles are effective in the page, otherwise the loader rolls back). `Ctrl+C` or closing the Terminal unloads the theme and restores the stock UI; Antigravity keeps running with its debug port open. Press `Cmd+Q` in Antigravity to close that port.
- If macOS blocks the loader through developer verification or Gatekeeper, stop and report it using the checklist in [runtime_loader/README.en.md](./packages/deployer/runtime_loader/README.en.md) section 8; do not disable system security protection.
- It attaches only to the process it started: it parses the child's DevTools banner on stderr, falls back to `DevToolsActivePort` after checking owner, mode `0600`, no symlink and a fresh write, and finally proves with `lsof` that every listener is loopback and the single PID is that child. Every read and write re-checks top frame, locked origin, denied paths and AGY preload markers atomically in one execution context. Only same-origin Hub pages are injected (their navigation history must contain the origin's `/` entry); `iframe`, preview panes, `/viewer` and `/api` are refused. Config passes a field whitelist and nothing is downloaded. This build injects only the first window that passes the checks and never overwrites or removes an existing external `__AD_ASTRA__` engine. `--verbose` prints only safe categories, never raw stderr, port/UUID, `err.details` or paths; feedback should include only exit code, versions and symptoms.
- It is unrelated to Studio's injection status: Studio will still report "not injected", and this path does not pretend to be an ASAR mount.
- **Honest status**: injection, reload, live config and teardown are covered by automated tests against the packaged assets in a real Chromium page, but this build has **not** been verified end to end on a real macOS machine running Antigravity 2.42.0. Setup, exit behaviour, risks and the feedback checklist live in [runtime_loader/README.en.md](./packages/deployer/runtime_loader/README.en.md).
- Regression tests: `python -m unittest packages/deployer/test_runtime_loader.py -v`.

### Manual installation and recovery

Run these commands from the repository root with the deployment scripts present. For a fresh source checkout, run `npm install` and `npm run build` first. Quit the host before patching. To stay on the original interface, disable Studio before restoring so it won’t reinject on startup.

**Python** · Check first, then choose apply or restore

```sh
python packages/deployer/patch_asar.py --check
python packages/deployer/patch_asar.py --apply
```

To restore the original archive — `python packages/deployer/patch_asar.py --restore`

**Windows PowerShell** · Apply and restart

```powershell
.\packages\deployer\apply_astra.ps1 -Action apply -RestartAntigravity
```

For recovery, replace `-Action apply` with `-Action restore`.

---

## Auto-injection and Studio

| Ad Astra Studio · Phase selection | Mandatory update banner |
| :---: | :---: |
| ![Ad Astra Studio · Phase selection](./docs/assets/real-studio.png) | ![Mandatory update banner](./docs/assets/real-update-banner.png) |

| Component | Responsibility |
| :--- | :--- |
| [Studio](./packages/mcp-studio/server/index.ts) · MCP App | Controls phases, density, startup text and updates. Preferences live outside the plugin in `~/.gemini/antigravity/ad-astra/config.json`. |
| [Injector](./packages/mcp-studio/server/auto-inject.ts) · ASAR v3 | A pure Node patcher preserves the original baseline and installs the host entry point. The external [ad-astra-main.js](./packages/deployer/ad-astra-main.js) lets routine script updates bypass archive rewrites. |
| [Workbench](./packages/host-overlay/src/main.ts) · Overlay | Uses [design tokens](./packages/design-tokens/src/index.ts) to render instruments, the home terminal and orbital field. A transparent cutout keeps the embedded BrowserView visible. |

When Windows locks the archive, WMI launches a one-shot helper outside the host’s Job Object. It waits for the host to exit, swaps the archive and terminates. The patch needs no resident daemon, leaves `CLOUD_CODE_URL` intact and uses no network proxy.

### Release channels

| Channel | Branch | [GitHub Releases](https://github.com/Apollyonin/astra-theme-antigravity/releases) |
| :--- | :--- | :--- |
| **Stable** | `main` | Three-part `X.Y.Z` releases carry the Latest marker and establish the mandatory update baseline |
| **Beta** | `beta` | Changes land first as `X.Y.Z.N` prereleases tagged `vX.Y.Z.N-beta`. Latest stays on Stable |

> The version badge reads GitHub's `releases/latest`, so it always shows the newest stable release; Beta tags never move it.

## Release and signing

The release script commits selected files through the GitHub API and uploads release assets with `gh release upload --clobber`. It can replace same-name assets. Fetch the remote branch after publishing and verify local differences before syncing your checkout.

### Local history archive

`release/` keeps only the bundle named by the manifest; older runtimes move to `release/archive/` together with a SHA-256 index:

```sh
python scripts/archive-history.py --dry-run   # plan only
python scripts/archive-history.py --apply     # move into release/archive/
python scripts/archive-history.py --verify    # check archive-index.json
python scripts/archive-history.py --restore ad-astra-runtime-v1.3.0.json.gz --apply
```

The tool only considers `ad-astra-runtime-v<version>.json.gz` files sitting directly in the release root. The manifest, the Studio tarball and `promo/` are never touched. A colliding target with a different hash aborts the run instead of overwriting history, and nothing is ever deleted.

### Ed25519 signatures

Starting with Beta 1.3.1.1, Studio requires a signed manifest for installation. Older clients still rely on hashes for their first upgrade. The release script signs the final manifest, including both package hashes, and verifies it against the [pinned public key](./packages/mcp-studio/server/release-public-key.ts) before publishing.

Keep `~/.ad-astra-signing/private.pem` outside the repository and back it up offline. A replacement key requires a transition release trusted by existing clients. The current script rejects mismatched keys.

## Ecosystem

**Obsidian Prism v1.1.0-beta.5**　Studio shows the dual-theme home override only while both themes are active. Choose the Lone Trail terminal or Prism Home Studio to avoid overlapping home screens. If Prism goes offline, Ad Astra takes over until Prism returns, then honors your preference again. Palette polarity, bottom bars and glow effects coordinate through host interfaces without edits to Prism.

**AGY Capsule and Antigrative Dashboard**　Turning a telemetry module off hides its corresponding native bar. Turning it back on restores the bar. **BYPASS** returns visibility control to each plugin.

## Author

**[@Apollyon_33](https://space.bilibili.com/38275638)** · GitHub: [Apollyonin/astra-theme-antigravity](https://github.com/Apollyonin/astra-theme-antigravity)

## Acknowledgements

| Project | Bilibili | GitHub |
| :--- | :--- | :--- |
| **Obsidian Prism** | [@泷MvI-ng](https://space.bilibili.com/263821388) | [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism) |
| **AGY Capsule** | [@鹿介](https://space.bilibili.com/12052601) | [Lumidarin/agy-capsule](https://github.com/Lumidarin/agy-capsule) |
| **Antigrative Dashboard** | [@不会起名字啊哈啊](https://space.bilibili.com/1677673651) | [ATtacK030130/antigrative-dashboard](https://github.com/ATtacK030130/antigrative-dashboard) |

---

<div align="center">

**PER ASPERA AD ASTRA**  
<sub>Through hardship to the stars</sub>

[Design system](./docs/DESIGN_SYSTEM.md) · [Acceptance checklist](./docs/ACCEPTANCE_CHECKLIST.md) · [MIT](./LICENSE)

</div>
