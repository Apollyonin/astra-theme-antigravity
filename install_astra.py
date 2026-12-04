#!/usr/bin/env python3
"""
ASTRA // LONE TRAIL Theme Installer for Antigravity (v0.1 Preview)
-------------------------------------------------------------------
Safely registers the `astra` theme into:
  %USERPROFILE%/.gemini/antigravity/custom_theme/app/theme.css
  %USERPROFILE%/.gemini/antigravity/custom_theme/app/renderer.js

Features:
  - Timestamped backups stored in ./backups/<YYYYMMDD_HHMMSS>/
  - 100% idempotent install/re-install (cleanly replaces previous Astra blocks)
  - Clean uninstall that leaves all 6 existing themes untouched
  - Automatic syntax & brace validation with rollback on error
"""

from __future__ import annotations

import argparse
import datetime as dt
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
SRC_CSS = ROOT_DIR / "src" / "astra.css"
SRC_JS = ROOT_DIR / "src" / "astra.js"
BACKUPS_DIR = ROOT_DIR / "backups"

AGY_CUSTOM_THEME_DIR = Path.home() / ".gemini" / "antigravity" / "custom_theme"
AGY_APP_DIR = AGY_CUSTOM_THEME_DIR / "app"
TARGET_CSS = AGY_APP_DIR / "theme.css"
TARGET_JS = AGY_APP_DIR / "renderer.js"
PATCHER_SCRIPT = AGY_CUSTOM_THEME_DIR / "injector" / "patch_asar_stable.py"

CSS_START = "/* === ASTRA-THEME:START === */"
CSS_END = "/* === ASTRA-THEME:END === */"

JS_START = "// === ASTRA-THEME:START ==="
JS_END = "// === ASTRA-THEME:END ==="

DIAL_ENTRY = (
    "  { id: 'astra',      short: '孤星',   label: 'Astra',   dot: '#e04f1f', "
    "sliceBg: '#f2e4dc', sliceInk: '#c43e12', say: '孤星远视轨道已锁定！' },"
)
TITLEBAR_ENTRY = "  astra:      { light: ['#e2dfd3', '#14171a'], dark: ['#080b0f', '#ebe8de'] },"
EXCLUDE_TOKENS = ", #astra-splash-root, #astra-hud-layer, #astra-telemetry-pill, #astra-switch-beam"
APPLY_HOOK = (
    "  if (window.__AGY_ASTRA__ && typeof window.__AGY_ASTRA__.sync === 'function') "
    "window.__AGY_ASTRA__.sync(normalized);"
)


def make_backup() -> Path:
    stamp = dt.datetime.now().strftime("%Y%m%d_%H%M%S")
    dest = BACKUPS_DIR / stamp
    dest.mkdir(parents=True, exist_ok=True)
    shutil.copy2(TARGET_CSS, dest / "theme.css")
    shutil.copy2(TARGET_JS, dest / "renderer.js")
    return dest


def restore_backup(backup_dir: Path) -> None:
    shutil.copy2(backup_dir / "theme.css", TARGET_CSS)
    shutil.copy2(backup_dir / "renderer.js", TARGET_JS)


def strip_css_block(text: str) -> str:
    pattern = re.compile(
        r"\r?\n?" + re.escape(CSS_START) + r".*?" + re.escape(CSS_END) + r"\r?\n?",
        re.DOTALL,
    )
    return re.sub(pattern, "\n", text).rstrip() + "\n"


def strip_js_astra(text: str) -> str:
    # Remove main module block
    block_pattern = re.compile(
        r"\r?\n?" + re.escape(JS_START) + r".*?" + re.escape(JS_END) + r"\r?\n?",
        re.DOTALL,
    )
    text = re.sub(block_pattern, "\n", text)

    # Remove inline line insertions
    lines = text.splitlines(keepends=True)
    filtered = []
    for ln in lines:
        stripped = ln.strip()
        if stripped.startswith("{ id: 'astra',"):
            continue
        if stripped.startswith("astra:") and "#e2dfd3" in stripped:
            continue
        if "window.__AGY_ASTRA__.sync(normalized)" in stripped:
            continue
        filtered.append(ln)
    text = "".join(filtered)

    # Remove selector additions and list entry
    text = text.replace(EXCLUDE_TOKENS, "")
    text = text.replace(", 'astra'", "").replace("'astra', ", "")
    return text


def validate_css_braces(css_text: str) -> tuple[bool, str]:
    depth = 0
    in_comment = False
    i = 0
    n = len(css_text)
    while i < n:
        if not in_comment and css_text[i : i + 2] == "/*":
            in_comment = True
            i += 2
            continue
        if in_comment and css_text[i : i + 2] == "*/":
            in_comment = False
            i += 2
            continue
        if not in_comment:
            if css_text[i] == "{":
                depth += 1
            elif css_text[i] == "}":
                depth -= 1
                if depth < 0:
                    return False, "Unmatched closing brace '}' in theme.css"
        i += 1
    if in_comment:
        return False, "Unclosed comment in theme.css"
    if depth != 0:
        return False, f"Unbalanced braces in theme.css (depth={depth})"
    return True, "CSS_OK"


def validate_js_syntax(js_path: Path) -> tuple[bool, str]:
    node = shutil.which("node")
    if not node:
        return False, "node executable not found on PATH for JS validation"
    script = (
        "const fs=require('fs');"
        "const code=fs.readFileSync(process.argv[1],'utf8');"
        "new Function(code);"
        "console.log('SYNTAX_OK');"
    )
    proc = subprocess.run(
        [node, "-e", script, str(js_path)],
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    if proc.returncode != 0 or "SYNTAX_OK" not in proc.stdout:
        return False, f"JS syntax validation failed: {proc.stderr or proc.stdout}"
    return True, "SYNTAX_OK"


def insert_before_anchor(text: str, anchor: str, insertion: str, label: str) -> str:
    idx = text.find(anchor)
    if idx < 0:
        raise RuntimeError(f"Anchor not found for {label}: {anchor!r}")
    return text[:idx] + insertion + text[idx:]


def insert_after_anchor(text: str, anchor: str, insertion: str, label: str) -> str:
    idx = text.find(anchor)
    if idx < 0:
        raise RuntimeError(f"Anchor not found for {label}: {anchor!r}")
    end = idx + len(anchor)
    return text[:end] + insertion + text[end:]


def cmd_install() -> int:
    for p in (SRC_CSS, SRC_JS, TARGET_CSS, TARGET_JS):
        if not p.exists():
            print(f"[ERROR] Missing required file: {p}", file=sys.stderr)
            return 1

    backup_dir = make_backup()
    print(f"[BACKUP] Saved originals to: {backup_dir}")

    try:
        src_css = SRC_CSS.read_text(encoding="utf-8").strip()
        src_js = SRC_JS.read_text(encoding="utf-8").strip()

        # 1. Patch theme.css
        css_orig = TARGET_CSS.read_text(encoding="utf-8")
        css_clean = strip_css_block(css_orig)
        css_new = f"{css_clean}\n{CSS_START}\n{src_css}\n{CSS_END}\n"
        ok_css, msg_css = validate_css_braces(css_new)
        if not ok_css:
            raise RuntimeError(msg_css)
        TARGET_CSS.write_text(css_new, encoding="utf-8")

        # 2. Patch renderer.js
        js_orig = TARGET_JS.read_text(encoding="utf-8")
        js = strip_js_astra(js_orig)

        # 2a. DIAL_THEMES
        dial_anchor = "{ id: 'bauhaus',    short: '包豪斯', label: '包豪斯',  dot: '#d13429', sliceBg: '#f6ebc4', sliceInk: '#b91c1c', say: '包豪斯几何印刷风' },"
        js = insert_after_anchor(js, dial_anchor, "\n" + DIAL_ENTRY, "DIAL_THEMES")

        # 2b. TITLEBAR_COLORS
        tb_anchor = "bauhaus:    { light: ['#e7e1d4', '#111111'], dark: ['#0e0e0d', '#f4f1ea'] },"
        js = insert_after_anchor(js, tb_anchor, "\n" + TITLEBAR_ENTRY, "TITLEBAR_COLORS")

        # 2c. EXCLUDE_SEL
        excl_anchor = "#hakimi-muse-stage, #hakimi-say, #agy-codex-ctx-btn, #agy-codex-ctx-popover, #agy-pulse-drawer, #agy-model-picker"
        js = insert_after_anchor(js, excl_anchor, EXCLUDE_TOKENS, "EXCLUDE_SEL")

        # 2d. ownControls
        own_anchor = "#hakimi-muse-stage, #hakimi-say, #agy-inline-theme-btn, #agy-theme-dial-pop, #agy-codex-ctx-btn, #agy-codex-ctx-popover, #agy-pulse-drawer, #agy-file-ctx-menu, #agy-model-picker"
        js = insert_after_anchor(js, own_anchor, EXCLUDE_TOKENS, "ownControls")

        # 2e. applyThemeMode hook
        apply_anchor = "  syncTitleBarOverlay(normalized);\n  return normalized;"
        if apply_anchor not in js:
            apply_anchor = "  syncTitleBarOverlay(normalized);\r\n  return normalized;"
        js = insert_before_anchor(
            js,
            "  return normalized;\n}" if "  return normalized;\n}" in js else "  return normalized;\r\n}",
            APPLY_HOOK + "\n",
            "applyThemeMode",
        )

        # 2f. window.__AGY_THEME__.list()
        list_anchor = "list: () => ['google', 'claude', 'nebula', 'everforest', 'kanagawa', 'bauhaus', 'off'],"
        list_repl = "list: () => ['google', 'claude', 'nebula', 'everforest', 'kanagawa', 'bauhaus', 'astra', 'off'],"
        if list_anchor not in js:
            raise RuntimeError("Anchor not found for window.__AGY_THEME__.list")
        js = js.replace(list_anchor, list_repl, 1)

        # 2g. Inject Astra runtime module BEFORE applyThemeMode(readThemeMode());
        init_anchor = "applyThemeMode(readThemeMode());"
        module_block = f"{JS_START}\n{src_js}\n{JS_END}\n\n"
        js = insert_before_anchor(js, init_anchor, module_block, "init anchor")

        TARGET_JS.write_text(js, encoding="utf-8")

        ok_js, msg_js = validate_js_syntax(TARGET_JS)
        if not ok_js:
            raise RuntimeError(msg_js)

        print(f"[CSS] {msg_css} -> {TARGET_CSS}")
        print(f"[JS]  {msg_js} -> {TARGET_JS}")
        print("[OK] ASTRA // LONE TRAIL v0.1 installed successfully.")
        print("     Reload Antigravity (Ctrl+R) or restart it, then select '孤星 / Astra' in the top-bar dial.")
        return 0
    except Exception as exc:
        print(f"[ROLLBACK] Install failed: {exc}", file=sys.stderr)
        restore_backup(backup_dir)
        return 1


def cmd_uninstall() -> int:
    for p in (TARGET_CSS, TARGET_JS):
        if not p.exists():
            print(f"[ERROR] Missing target file: {p}", file=sys.stderr)
            return 1

    backup_dir = make_backup()
    print(f"[BACKUP] Saved pre-uninstall state to: {backup_dir}")

    try:
        css_clean = strip_css_block(TARGET_CSS.read_text(encoding="utf-8"))
        ok_css, msg_css = validate_css_braces(css_clean)
        if not ok_css:
            raise RuntimeError(msg_css)
        TARGET_CSS.write_text(css_clean, encoding="utf-8")

        js_clean = strip_js_astra(TARGET_JS.read_text(encoding="utf-8"))
        TARGET_JS.write_text(js_clean, encoding="utf-8")
        ok_js, msg_js = validate_js_syntax(TARGET_JS)
        if not ok_js:
            raise RuntimeError(msg_js)

        print(f"[OK] ASTRA removed cleanly ({msg_css}, {msg_js}).")
        return 0
    except Exception as exc:
        print(f"[ROLLBACK] Uninstall failed: {exc}", file=sys.stderr)
        restore_backup(backup_dir)
        return 1


def cmd_status() -> int:
    css_text = TARGET_CSS.read_text(encoding="utf-8") if TARGET_CSS.exists() else ""
    js_text = TARGET_JS.read_text(encoding="utf-8") if TARGET_JS.exists() else ""

    css_installed = CSS_START in css_text and 'html[data-agy-theme="astra"]' in css_text
    js_installed = JS_START in js_text and "id: 'astra'" in js_text and "__AGY_ASTRA__" in js_text

    print(f"Target CSS : {TARGET_CSS} (astra={'INSTALLED' if css_installed else 'NOT INSTALLED'})")
    print(f"Target JS  : {TARGET_JS} (astra={'INSTALLED' if js_installed else 'NOT INSTALLED'})")

    if BACKUPS_DIR.exists():
        baks = sorted(p.name for p in BACKUPS_DIR.iterdir() if p.is_dir())
        print(f"Backups    : {len(baks)} ({', '.join(baks[-3:]) if baks else 'none'})")
    else:
        print("Backups    : 0")

    if PATCHER_SCRIPT.exists():
        print("--- Antigravity app.asar hook status ---")
        proc = subprocess.run([sys.executable, str(PATCHER_SCRIPT), "--check"], text=True)
        return proc.returncode
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="ASTRA // LONE TRAIL Antigravity Theme Installer")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--install", action="store_true", help="Install or update Astra theme into Antigravity")
    group.add_argument("--uninstall", action="store_true", help="Cleanly remove Astra theme from Antigravity")
    group.add_argument("--status", action="store_true", help="Check installation and app.asar hook status")
    args = parser.parse_args()

    if args.install:
        return cmd_install()
    if args.uninstall:
        return cmd_uninstall()
    return cmd_status()


if __name__ == "__main__":
    raise SystemExit(main())
