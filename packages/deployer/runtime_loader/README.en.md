# Ad Astra · macOS runtime loader (experimental)

A no-repack way to try the theme: by default the loader starts the **unmodified** signed
`Antigravity.app` you already have, using the local debugging bridge Antigravity
ships with, then injects the packaged `overlay.js` / `overlay.css` into the window
it started itself.

- Never writes into the `.app`, never edits `app.asar`, never re-signs anything.
- Only the optional installer registers a per-user LaunchAgent at login.
- Stop the loader (or Cmd+Q Antigravity) and the theme unloads; the stock UI is back.

> **Status**: experimental. Injection, re-injection after reload, live config and
> teardown are covered by automated tests against the packaged assets in a real
> Chromium page. This build has **not** been verified end to end on a real macOS
> machine running Antigravity 2.42.0, so please use the feedback checklist below
> if anything looks wrong.

---

## 1. Requirements

| Item | Requirement |
| :-- | :-- |
| OS | macOS 12 or newer |
| Antigravity | Official build in `/Applications/Antigravity.app` (Insiders also detected) |
| Node.js | **22 or newer** (uses the built-in `WebSocket`; there is nothing to `npm install`) |

```bash
node -v   # v22.x or newer
```

No Node yet? Install the LTS build from <https://nodejs.org/>.

---

## 2. Three steps

1. **Quit Antigravity completely** (`Cmd+Q`) and make sure no Dock icon remains.
   The loader must start the process itself to receive a private debugging port;
   if an instance is already running it exits without changing anything.
2. Unzip and keep the whole `ad-astra-runtime-loader-v<X.Y.Z.N>-beta` folder anywhere,
   for example on the Desktop. It does not belong in `/Applications`; replace
   `<X.Y.Z.N>` with the actual version.
3. Double-click **`Ad Astra Runtime`** (`Ad Astra Runtime.command`).

If macOS blocks the loader through "unidentified developer" verification or
Gatekeeper, **stop** and report it using section 8. Do **not** disable Gatekeeper or
system security protection, and do not run `xattr` to remove the quarantine attribute.

A successful run prints:

```
[astra ..:..:..] Ad Astra runtime loader <X.Y.Z.N>
[astra ..:..:..] overlay <X.Y.Z.N> is active in the Antigravity window.
```

Only `is active in the Antigravity window` counts as success: by then the loader
has confirmed the theme API exists *and* that the `--astra-*` style variables are
actually readable in the page cascade. An API without effective styles is treated
as a failure and rolled back. Keep that Terminal window open: it *is* the loader.
Closing it or pressing `Ctrl+C` only unloads the theme and restores the stock UI;
Antigravity keeps running and nothing is lost, but its local debugging port stays
open until you quit Antigravity with `Cmd+Q`.

Prefer a shell?

```bash
node astra-runtime-loader.mjs
node astra-runtime-loader.mjs --verbose     # handshake details
node astra-runtime-loader.mjs --dry-run     # inspect config and assets only
node astra-runtime-loader.mjs --attach      # attach to an already-running Antigravity with CDP
node astra-runtime-loader.mjs --watch       # stay idle and auto-attach whenever CDP is available
```

### Optional: LaunchAgent + dockable launcher (no Terminal window)

If you don't want to re-run the script every time Antigravity restarts, install the optional `LaunchAgent` and launcher app (neither `/Applications/Antigravity.app` nor any third-party launcher is modified):

```bash
./install-launchagent.sh install-launcher       # Recommended: standalone dockable icon, no daemon (isolated from Prism)
./install-launchagent.sh install                # LaunchAgent + ~/Applications/Antigravity Ad Astra.app
./install-launchagent.sh install --no-launcher  # LaunchAgent only (auto-attach whenever CDP is open)
./install-launchagent.sh status                 # inspect status
./install-launchagent.sh uninstall              # remove LaunchAgent and launcher cleanly
```

With `install-launcher`, pin `~/Applications/Antigravity Ad Astra.app` to the Dock: launching it opens Ad Astra alone with no Terminal window and no dependency on Prism, and exits with Antigravity; launching `Antigravity Prism.app` is left completely untouched.

---

## 3. What happens while it runs

- Antigravity is launched with `--remote-debugging-port=0`, so the port is random.
- In default mode the loader attaches only to **the process it just started**: it first parses the
  child's stderr for `DevTools listening on ws://127.0.0.1:<port>/devtools/browser/<uuid>`,
  falls back to `~/Library/Application Support/Antigravity/DevToolsActivePort`, and
  accepts that file only when it is a regular non-symlink file owned by you, mode
  `0600`, written after this launch. Finally `lsof` must prove every listening
  address is `127.0.0.1`/`[::1]`, that there is a single PID, and that this PID is
  the child. Any failed check aborts before injection.
- Only pages that pass the trust policy are touched: `http(s)` on a loopback host,
  title containing `Antigravity`, path outside `/viewer`, `/preview`, `/sandbox`,
  `/stream`, `/api`, and an `origin/` entry in the navigation history (the Hub boot
  URL). That origin is then locked; other routes on it are fine, other origins are
  not. `iframe` and webview targets are never injected.
- Every read and write (injection, config push, teardown) re-checks inside one
  atomic script in the same page execution context: top frame, locked origin,
  denied paths, and the host preload markers exposed by Antigravity through
  `contextBridge` (`nativeStorage`, `agent`, `electronNative`, and others). So a
  page that navigates to same-origin `/viewer`, or to a spoofed page on another
  port, is not touched.
- Each run generates a random token and stores it on the page; config pushes and
  teardown act only on the overlay that carries this session's token. If the page
  already contains an `__AD_ASTRA__` installed by another source (for example the
  ASAR mount in a repacked app), the loader does not overwrite it and does not
  remove it on exit.
- Navigating or reloading re-injects automatically; re-injection into the same
  document is idempotent and never starts a second overlay.
- Every 1.5 s the loader stat-polls the config files and pushes the **sanitised**
  config into the page when they change, with no restart.

---

## 4. Stopping and restoring

| Action | Result |
| :-- | :-- |
| `Ctrl+C` in Terminal | Theme unloaded, stock UI back, Antigravity keeps running, **debug port stays open** |
| Close the Terminal window (`SIGHUP`) | Same: unloads the theme only, the debug port stays open |
| `Cmd+Q` Antigravity | The injected page closes and the debug port closes with it; the loader exits |
| Force-kill the Terminal | Theme disappears with the page; next launch is stock |

**Important**: `Ctrl+C` only unloads the theme and detaches the loader; it does
**not** close Antigravity's local debugging port (Antigravity owns that port; the
loader never kills processes or modifies the app). To close the debugging port,
quit Antigravity with `Cmd+Q`.

Teardown calls the theme's own `__AD_ASTRA_DISPOSE__()`, then removes
`data-astra-*` attributes, `adastra-*` classes, `#adastra-runtime-loader-style`
and remaining `adastra-*` nodes, and deletes `window.__AD_ASTRA__` and friends.
No files or services are left for you to clean up; an `__AD_ASTRA__` that this
session did not install is never touched.

---

## 5. What it deliberately does not do

- Only `--attach` and `--watch` use an existing instance. They match the executable path via `ps`, check port file ownership and permissions without a launch timestamp, and require a single matching loopback listener PID via `lsof`.
- No debug port exposed beyond `127.0.0.1`, and never a fixed port.
- No reading or uploading of tokens, cookies or conversation content.
- No remote downloads: only the two files in `assets/`.
- No injection into third-party pages, preview panes or sub-frames.
- No treating config as code: `theme.json` and `config.json` pass a field
  whitelist, and unknown keys, wrong types, out-of-range numbers, stale or unknown
  `pendingCommand` values are dropped.
- No pretending to be an ASAR mount: Studio will still report "not injected". That
  is expected for this path.

---

## 6. Configuration

Two read-only layers, later wins:

1. `theme.json` in this folder (portable layer; defaults to `enabled: true`,
   `preset: lunar`).
2. `~/.gemini/antigravity/ad-astra/config.json` (written by Studio; override the
   directory with `AD_ASTRA_HOME`).

Accepted fields: `enabled`, `preset`, `density`, `homeStyle`, `locale`,
`updateChannel`, `motion`, `bootOnStart`, `sound`, `constellation`, `lowPower`,
`schedule` (4 fields), `telemetry` (7 booleans), `typography` (font enums plus two
booleans), `customEpigraphs` (the six phases only, plain text, tags stripped,
≤120 chars) and `pendingCommand` (`replay_boot` / `test_shockwave`, issued within
15 s).

To change phase, edit `"preset"` in `theme.json` to one of `starfield`, `rhine`,
`stasis`, `monochrome`, `cathode` and save; it applies in a second or two.
JSON does not support comments, so do not add them.

---

## 7. Troubleshooting

| Exit | Meaning | Fix |
| :-- | :-- | :-- |
| `0` | Clean end | — |
| `2` | Node or Antigravity.app missing | Install Node 22+, move the app to `/Applications`, or pass the path |
| `3` | Antigravity already running | Quit with `Cmd+Q`, run again |
| `4` | DevTools handshake failed | Port file not from this launch, wrong mode/owner, or `lsof` found a non-loopback or non-unique listener; `--verbose` prints only a safe category |
| `5` | No window passed the trust policy in time | Wait for the Hub to finish loading; report if it never succeeds |
| `6` | Injection failed | Possibly CSP, or the theme API appeared while styles were not effective (the loader rolls back and leaves no residue); `--verbose` prints only a category |
| `130` | Interrupted (`Ctrl+C`) | Theme unloaded, stock UI back; Antigravity keeps running with its debug port open until you quit it with `Cmd+Q` |

**About `--verbose`**: it adds only safe category logs (handshake stage, rejection
reasons, injection/config results). It does **not** print the child process's raw
stderr, the DevTools WebSocket address or UUID, the port number, `err.details`,
config file paths, or any token.

---

## 8. Feedback checklist

When reporting a problem, include only **safe diagnostics** — do not paste raw logs
or screenshots that contain sensitive details:

1. `node -v`, macOS version, Antigravity version (`2.42.0`).
2. The loader exit code (`echo $?`), or the last `[astra ..:..:..]` category line.
3. What you saw: nothing changed / partly styled / flashed then reverted / a message.
4. Whether another theme plugin (for example Obsidian Prism) is installed, and
   whether both should coexist.
5. For partial styling, describe where it happens and how it looks;
   **do not** send the DevTools address, the contents of `DevToolsActivePort`,
   full Terminal output, usernames/paths, tokens or cookies.

---

## 9. Contents

```
ad-astra-runtime-loader-v<X.Y.Z.N>-beta/
├── Ad Astra Runtime.command      # double-click entry (Terminal wrapper)
├── astra-runtime-loader.mjs      # validation, handshake, injection, config, teardown
├── astra-runtime-core.mjs        # CDP client, trust policy, config sanitiser, scripts
├── theme.json                    # portable config layer
├── assets/overlay.js             # packaged theme (no downloads)
├── assets/overlay.css
├── VERSION                       # actual version (<X.Y.Z.N>)
├── SHA256SUMS                    # checksums
├── README.md
└── README.en.md
```
