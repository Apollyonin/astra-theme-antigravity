#!/usr/bin/env python3
"""
AD ASTRA STUDIO // Official Antigravity Plugin Deployer
-------------------------------------------------------
Packages and deploys @ad-astra/mcp-studio build artifacts into:
  ~/.gemini/config/plugins/ad-astra-studio/

Usage:
  python packages/deployer/sync_plugin.py --check
  python packages/deployer/sync_plugin.py --dry-run
  python packages/deployer/sync_plugin.py --sync
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
from pathlib import Path

DEPLOYER_DIR = Path(__file__).resolve().parent
REPO_ROOT = DEPLOYER_DIR.parent.parent
STUDIO_DIST_DIR = REPO_ROOT / "packages" / "mcp-studio" / "dist"
SERVER_MJS_SRC = STUDIO_DIST_DIR / "server.mjs"
STUDIO_HTML_SRC = STUDIO_DIST_DIR / "studio.html"

DEFAULT_PLUGIN_DIR = Path.home() / ".gemini" / "config" / "plugins" / "ad-astra-studio"

PLUGIN_JSON = {
    "name": "ad-astra-studio",
    "displayName": "Ad Astra Studio",
    "version": "1.1.2.1",
    "description": "Ad Astra // LONE TRAIL Flight Control Studio MCP App for Antigravity: switch four orbital phases, circadian schedules, medallion FX, layout density, and custom epigraphs (Official Safe Mode, zero proxy).",
    "logo": "assets/logo.svg",
    "suggestedPrompts": [
        "打开 Ad Astra Studio 控制台，切换孤星四阶段视觉与昼夜自动日程",
        "检查当前 Ad Astra 主题配置、布局密度与 Track A 同步状态",
        "为当前阶段自定义启动词并重播 Ad Astra 5 阶段序幕动画",
    ],
    "author": "Apollyonin",
    "homepage": "https://github.com/Apollyonin/astra-theme-antigravity",
    "repository": "https://github.com/Apollyonin/astra-theme-antigravity",
}

MCP_CONFIG_JSON = {
    "mcpServers": {
        "ad-astra": {
            "command": "node",
            "args": ["${PLUGIN_ROOT}/dist/server.mjs"],
        }
    }
}

LOGO_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <rect x="12" y="12" width="104" height="104" rx="18" fill="#16181C" stroke="#E59A38" stroke-width="2.5"/>
  <circle cx="64" cy="60" r="34" stroke="#74B8AE" stroke-opacity="0.45" stroke-width="1.6" stroke-dasharray="5 4"/>
  <ellipse cx="64" cy="60" rx="40" ry="15" transform="rotate(-22 64 60)" stroke="#B93A32" stroke-width="2.2"/>
  <path d="M48 68c-4.4 0-8-3.6-8-8s3.6-8 8-8c5.6 0 9.6 5.6 13.3 8 3.7 2.4 7.7 8 13.3 8 4.4 0 8-3.6 8-8s-3.6-8-8-8c-5.6 0-9.6 5.6-13.3 8-3.7 2.4-7.7 8-13.3 8z" stroke="#F4F2EA" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  <line x1="44.5" y1="60" x2="51.5" y2="60" stroke="#F4F2EA" stroke-width="2.2" stroke-linecap="round"/>
  <line x1="48" y1="56.5" x2="48" y2="63.5" stroke="#F4F2EA" stroke-width="2.2" stroke-linecap="round"/>
  <line x1="71.5" y1="60" x2="78.5" y2="60" stroke="#F4F2EA" stroke-width="2.2" stroke-linecap="round"/>
  <rect x="28" y="96" width="24" height="4" fill="#B93A32"/>
  <rect x="52" y="96" width="24" height="4" fill="#E59A38"/>
  <rect x="76" y="96" width="24" height="4" fill="#74B8AE"/>
</svg>
"""

SKILL_MD = """---
name: ad-astra
description: Open the Ad Astra // LONE TRAIL Flight Control Studio MCP App or inspect current Lone Trail theme phase, schedule, density, and Track A sync status. Use when the user asks to open Ad Astra Studio, switch Lone Trail phases, configure circadian theme schedules, or check Ad Astra theme status.
---

# Ad Astra Studio Skill

- When the user asks to open the Ad Astra Flight Control Studio, change visual phases (`lunar`, `starfield`, `rhine`, `stasis`), configure day/night schedules, density, or custom epigraphs, call the `open_flight_control` tool (which opens the `Ad Astra Studio` panel in the side pane or global view).
- When the user only asks to inspect the current theme state or deployment status without opening UI, call `ad_astra_get_status`.
- Never use `localStorage` or external proxies; configuration changes are persisted cleanly via the MCP server to `~/.gemini/antigravity/ad-astra/config.json`.
"""

PLUGIN_README = """# Ad Astra Studio (Official MCP App Plugin)

Track B Flight Control Studio for **Ad Astra // LONE TRAIL v1.1.2.1**.

- Entrypoints: `aux_pane` (Side Pane `+`) and `global` (Left Sidebar)
- Shared Config: `~/.gemini/antigravity/ad-astra/config.json`
- Official Safe Mode: zero proxy, zero `localStorage`, single-file CSP-compliant MCP App (`ui://ad-astra/studio.html`).
"""


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while chunk := fh.read(1048576):
            h.update(chunk)
    return h.hexdigest()


def write_text_atomic(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def run_check(plugin_dir: Path) -> int:
    expected = [
        plugin_dir / "plugin.json",
        plugin_dir / "mcp_config.json",
        plugin_dir / "assets" / "logo.svg",
        plugin_dir / "skills" / "ad-astra" / "SKILL.md",
        plugin_dir / "dist" / "server.mjs",
        plugin_dir / "dist" / "studio.html",
    ]
    print(f"plugin dir : {plugin_dir}")
    all_ok = True
    for item in expected:
        exists = item.exists()
        if not exists:
            all_ok = False
        size = item.stat().st_size if exists else 0
        print(f"  [{'OK' if exists else 'MISSING'}] {item.relative_to(plugin_dir)} ({size} bytes)")
    return 0 if all_ok else 1


def run_sync(plugin_dir: Path, dry_run: bool) -> int:
    for src in (SERVER_MJS_SRC, STUDIO_HTML_SRC):
        if not src.exists():
            raise SystemExit(f"missing built studio artifact: {src} (run `npm run build` first)")

    if dry_run:
        print(f"[DRY-RUN PASS] ready to deploy ad-astra-studio to {plugin_dir}")
        print(f"  server.mjs  : {SERVER_MJS_SRC.stat().st_size} bytes (sha256={sha256_file(SERVER_MJS_SRC)[:12]})")
        print(f"  studio.html : {STUDIO_HTML_SRC.stat().st_size} bytes (sha256={sha256_file(STUDIO_HTML_SRC)[:12]})")
        return 0

    write_text_atomic(plugin_dir / "plugin.json", json.dumps(PLUGIN_JSON, indent=2, ensure_ascii=False) + "\n")
    write_text_atomic(plugin_dir / "mcp_config.json", json.dumps(MCP_CONFIG_JSON, indent=2, ensure_ascii=False) + "\n")
    write_text_atomic(plugin_dir / "README.md", PLUGIN_README)
    write_text_atomic(plugin_dir / "assets" / "logo.svg", LOGO_SVG)
    write_text_atomic(plugin_dir / "skills" / "ad-astra" / "SKILL.md", SKILL_MD)

    dist_out = plugin_dir / "dist"
    dist_out.mkdir(parents=True, exist_ok=True)
    shutil.copy2(SERVER_MJS_SRC, dist_out / "server.mjs")
    shutil.copy2(STUDIO_HTML_SRC, dist_out / "studio.html")

    print(f"[OK] Deployed ad-astra-studio plugin to {plugin_dir}")
    return run_check(plugin_dir)


def main() -> int:
    ap = argparse.ArgumentParser(description="Deploy Ad Astra Studio MCP App plugin")
    ap.add_argument("--plugin-dir", help="Explicit target plugin directory")
    group = ap.add_mutually_exclusive_group()
    group.add_argument("--check", action="store_true", help="Verify installed plugin files")
    group.add_argument("--dry-run", action="store_true", help="Verify build artifacts without writing plugin dir")
    group.add_argument("--sync", action="store_true", help="Deploy built plugin artifacts")
    args = ap.parse_args()

    plugin_dir = Path(args.plugin_dir).resolve() if args.plugin_dir else DEFAULT_PLUGIN_DIR
    if args.check:
        return run_check(plugin_dir)
    return run_sync(plugin_dir, dry_run=args.dry_run)


if __name__ == "__main__":
    raise SystemExit(main())
