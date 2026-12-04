# Ad Astra // LONE TRAIL (`ad-astra-studio`) — Avionics Workbench for Antigravity

A dual-track decoupled **NASA-Punk / Farsightedness / Dieter Rams cassette-futurism** theme and Flight Control Studio MCP App for **Google Antigravity**, built with Google Stitch and React.

---

## AGY Market Installation & `app.asar` Host Patching (Important)

This plugin uses **Official Safe Mode** (zero MITM proxy, never modifies `CLOUD_CODE_URL`) and ships two tracks:
- **Track B (`Ad Astra Studio`)**: Official single-file MCP App (`aux_pane` + `global` sidebar) and `/ad-astra` skill — works immediately after install/update.
- **Track A (`host-overlay`)**: Prebuilt `overlay.js` / `overlay.css` workbench styling applied to Antigravity's `resources/app.asar`.

1. **After first install** and **after every AGY Market update**, open the plugin directory (`%USERPROFILE%\.gemini\config\plugins\ad-astra-studio\`) and apply the prebuilt host patch, then restart Antigravity:
   ```powershell
   # Apply prebuilt app.asar patch and restart Antigravity (no npm build needed)
   .\packages\deployer\apply_astra.ps1 -Action apply -RestartAntigravity

   # Or inspect / manually apply / losslessly restore original Antigravity app.asar
   python packages/deployer/patch_asar.py --check
   python packages/deployer/patch_asar.py --apply
   .\packages\deployer\apply_astra.ps1 -Action restore -RestartAntigravity
   ```
2. **Persistent user settings**: Theme phase, circadian schedules, density, and custom epigraphs are stored in `~/.gemini/antigravity/ad-astra/config.json`, safely preserved across plugin updates.

---

## Development & Build Commands

```powershell
npm install
npm run typecheck
npm run build
npm run pack:release
npm run sync:all
```

---

## Safety & Compliance

- **100% Official Upstream Traffic**: No MITM proxy, no `CLOUD_CODE_URL` override, no core JS/IPC interception.
- **No Background Daemons**: Static bundle injection with baseline archiving and lossless one-command restore.

---

## License

MIT License — see [`LICENSE`](./LICENSE).
