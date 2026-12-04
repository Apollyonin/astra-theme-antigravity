#!/usr/bin/env python3
"""
ASTRA ENGINE v1.0 // Standalone Lossless Antigravity ASAR Engine Patcher
------------------------------------------------------------------------
Completely independent of custom_theme or any third-party plugin.
Stores baselines, fallback assets, config, and state under:
  ~/.gemini/antigravity/astra_engine/

Usage:
  python patch_asar_astra.py --check
  python patch_asar_astra.py --sync-assets
  python patch_asar_astra.py --dry-run [--strip-legacy]
  python patch_asar_astra.py --apply [--strip-legacy]
  python patch_asar_astra.py --ensure [--strip-legacy]
  python patch_asar_astra.py --restore
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ENGINE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = ENGINE_DIR.parent
MAIN_JS_SRC = ENGINE_DIR / "astra-engine-main.js"
RUNTIME_JS_SRC = ENGINE_DIR / "astra-runtime.js"
CORE_CSS_SRC = PROJECT_ROOT / "themes" / "astra-core.css"
PRESETS_SRC = PROJECT_ROOT / "themes" / "presets.json"

ASTRA_HOME = Path.home() / ".gemini" / "antigravity" / "astra_engine"
BASELINES_DIR = ASTRA_HOME / "baselines"
ASSETS_DIR = ASTRA_HOME / "assets"
CONFIG_FILE = ASTRA_HOME / "config.json"
STATE_FILE = ASTRA_HOME / "state.json"
LOCK_FILE = ASTRA_HOME / "patch.lock"

ASTRA_MAIN_ENTRY = "dist/astra-engine-main.js"
UTILS_FILE = "dist/utils.js"
MARK_ATTACH = "astra-engine-attach-v1"
PATCHER_VERSION = 1

UTILS_ANCHOR = "    registerWindowWebContents(win, hubContents);\n"
UTILS_SNIPPET = (
    f"    // [{MARK_ATTACH}] standalone Astra theme engine; must run before loadURL()\n"
    "    try {\n"
    "        require('./astra-engine-main').attach(hubContents);\n"
    "    } catch (error) {\n"
    "        console.error('[astra-engine] attach error:', error && error.message);\n"
    "    }\n"
)

LEGACY_SNIPPET_RE = re.compile(
    r"    // \[agy-theme-attach-v2\].*?\n    try \{\n        require\('./custom-theme-main'\)\.attach\(hubContents\);\n    \} catch \(error\) \{\n        console\.error\('\[agy-theme\] attach error:', error && error\.message\);\n    \}\n",
    re.DOTALL,
)
ASTRA_SNIPPET_RE = re.compile(
    r"    // \[astra-engine-attach-v1\].*?\n    try \{\n        require\('./astra-engine-main'\)\.attach\(hubContents\);\n    \} catch \(error\) \{\n        console\.error\('\[astra-engine\] attach error:', error && error\.message\);\n    \}\n",
    re.DOTALL,
)


def detect_install_dir(explicit: str | None = None) -> Path:
    if explicit:
        return Path(explicit).resolve()
    env_dir = os.environ.get("ANTIGRAVITY_INSTALL_DIR", "").strip()
    if env_dir and Path(env_dir).is_dir():
        return Path(env_dir).resolve()
    local_app = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
    prog_files = os.environ.get("ProgramFiles")
    candidates = [
        Path(local_app) / "Programs" / "antigravity",
        Path(local_app) / "Programs" / "Antigravity",
    ]
    if prog_files:
        candidates.append(Path(prog_files) / "Antigravity")
    for c in candidates:
        if (c / "resources" / "app.asar").exists():
            return c
    return candidates[0]


INSTALL_DIR = detect_install_dir()
RES_DIR = INSTALL_DIR / "resources"
ASAR_PATH = RES_DIR / "app.asar"
VERSION_FILE = INSTALL_DIR / "version"


def configure_install_dir(explicit: str | None = None) -> None:
    global INSTALL_DIR, RES_DIR, ASAR_PATH, VERSION_FILE
    INSTALL_DIR = detect_install_dir(explicit)
    RES_DIR = INSTALL_DIR / "resources"
    ASAR_PATH = RES_DIR / "app.asar"
    VERSION_FILE = INSTALL_DIR / "version"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while chunk := fh.read(1048576):
            h.update(chunk)
    return h.hexdigest()


def read_asar(path: Path):
    raw = path.read_bytes()
    header_size = struct.unpack("<I", raw[4:8])[0]
    json_size = struct.unpack("<I", raw[12:16])[0]
    header = json.loads(raw[16 : 16 + json_size].decode("utf-8"))
    base = 8 + header_size
    return raw, header, base


def iter_entries(header: dict):
    out = []

    def walk(node, prefix):
        for name, value in node.get("files", {}).items():
            full = f"{prefix}/{name}" if prefix else name
            if "files" in value:
                walk(value, full)
            else:
                out.append((full, value))

    walk(header, "")
    return out


def read_version(asar_path: Path | None = None) -> str:
    shell_ver = "unknown"
    if VERSION_FILE.exists():
        v = VERSION_FILE.read_text("utf-8", errors="replace").strip()
        if v:
            shell_ver = v
    app_ver = None
    try:
        raw, header, base = read_asar(asar_path or ASAR_PATH)
        files = dict(iter_entries(header))
        entry = files.get("package.json")
        if entry and not entry.get("unpacked"):
            off = int(entry["offset"])
            pkg = json.loads(raw[base + off : base + off + entry["size"]].decode("utf-8", "replace"))
            app_ver = str(pkg.get("version") or "").strip() or None
    except Exception:
        app_ver = None
    return f"{app_ver}+{shell_ver}" if app_ver else shell_ver


def integrity_of(blob: bytes) -> dict:
    block_size = 4194304
    digest = hashlib.sha256(blob).hexdigest()
    blocks = []
    if len(blob) == 0:
        blocks.append(digest)
    else:
        for i in range(0, len(blob), block_size):
            blocks.append(hashlib.sha256(blob[i : i + block_size]).hexdigest())
    return {
        "algorithm": "SHA256",
        "hash": digest,
        "blockSize": block_size,
        "blocks": blocks,
    }


def serialize_pickle_header(json_bytes: bytes) -> bytes:
    json_len = len(json_bytes)
    inner = ((4 + json_len) + 3) & ~3
    outer = ((4 + inner) + 3) & ~3
    buf = bytearray()
    buf += struct.pack("<I", 4)
    buf += struct.pack("<I", outer)
    buf += struct.pack("<I", inner)
    buf += struct.pack("<I", json_len)
    buf += json_bytes
    buf += b"\x00" * (8 + outer - len(buf))
    return bytes(buf)


def verify_asar(path: Path) -> list[str]:
    raw, header, base = read_asar(path)
    entries = iter_entries(header)
    problems = []

    h0, h1, h2, h3 = struct.unpack("<IIII", raw[0:16])
    exp_inner = ((4 + h3) + 3) & ~3
    exp_outer = ((4 + exp_inner) + 3) & ~3
    if h0 != 4:
        problems.append(f"header[0] should be 4, got {h0}")
    if h2 != exp_inner:
        problems.append(f"header[2] {h2} != expected inner {exp_inner}")
    if h1 != exp_outer:
        problems.append(f"header[1] {h1} != expected outer {exp_outer}")
    if base != 8 + h1:
        problems.append(f"base {base} != 8 + header size {8 + h1}")
    if base % 4 != 0:
        problems.append(f"base {base} is not 4-byte aligned")
    if raw[16 + h3 : base].strip(b"\x00"):
        problems.append("non-zero padding after JSON header")

    cursor = 0
    for rel, entry in entries:
        if entry.get("unpacked"):
            continue
        off = int(entry["offset"])
        size = int(entry["size"])
        blob = raw[base + off : base + off + size]
        if len(blob) != size:
            problems.append(f"{rel}: short read")
            continue
        integ = entry.get("integrity") or {}
        declared = integ.get("hash")
        if declared and hashlib.sha256(blob).hexdigest() != declared:
            problems.append(f"{rel}: integrity hash mismatch")
        cursor = max(cursor, off + size)

    if base + cursor != len(raw):
        problems.append(f"trailing mismatch: {base + cursor} vs {len(raw)}")

    for rel, entry in entries:
        if entry.get("unpacked"):
            disk = RES_DIR / "app.asar.unpacked" / rel.replace("/", os.sep)
            if not disk.exists():
                problems.append(f"{rel}: unpacked file missing on disk")
    return problems


def inspect_asar(path: Path) -> dict:
    raw, header, base = read_asar(path)
    files = dict(iter_entries(header))

    def text_of(rel: str) -> str:
        entry = files.get(rel)
        if not entry or entry.get("unpacked"):
            return ""
        off = int(entry["offset"])
        return raw[base + off : base + off + entry["size"]].decode("utf-8", "replace")

    utils = text_of(UTILS_FILE)
    return {
        "size": len(raw),
        "entries": len(files),
        "unpacked": sum(1 for _, e in files.items() if e.get("unpacked")),
        "has_astra_attach": MARK_ATTACH in utils,
        "has_astra_main": ASTRA_MAIN_ENTRY in files,
        "has_legacy_attach": "agy-theme-attach-v2" in utils,
        "has_legacy_main": "dist/custom-theme-main.js" in files,
        "anchor_count": utils.count(UTILS_ANCHOR),
    }


def antigravity_running() -> bool:
    if sys.platform != "win32":
        return False
    try:
        ps_cmd = (
            "Get-CimInstance Win32_Process -Filter \"Name='Antigravity.exe'\" | "
            "Where-Object { $_.CommandLine -notlike '*--import=*' } | "
            "Select-Object -First 1 -ExpandProperty ProcessId"
        )
        out = subprocess.check_output(
            ["powershell", "-NoProfile", "-Command", ps_cmd],
            stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        ).decode("utf-8", "replace").strip()
        return bool(out)
    except Exception:
        return False


def acquire_lock(timeout_s: float = 5.0) -> None:
    ASTRA_HOME.mkdir(parents=True, exist_ok=True)
    deadline = time.time() + timeout_s
    while True:
        try:
            fd = os.open(str(LOCK_FILE), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            os.write(fd, str(os.getpid()).encode("ascii"))
            os.close(fd)
            return
        except FileExistsError:
            try:
                if time.time() - LOCK_FILE.stat().st_mtime > 30:
                    LOCK_FILE.unlink(missing_ok=True)
                    continue
            except OSError:
                pass
            if time.time() >= deadline:
                raise SystemExit("another patch_asar_astra process holds the lock")
            time.sleep(0.1)


def release_lock() -> None:
    LOCK_FILE.unlink(missing_ok=True)


def load_state() -> dict:
    if not STATE_FILE.exists():
        return {}
    try:
        return json.loads(STATE_FILE.read_text("utf-8"))
    except Exception:
        return {}


def save_state(state: dict) -> None:
    ASTRA_HOME.mkdir(parents=True, exist_ok=True)
    tmp = STATE_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, STATE_FILE)


def sync_assets_and_config() -> None:
    (ASSETS_DIR / "themes").mkdir(parents=True, exist_ok=True)
    (ASSETS_DIR / "engine").mkdir(parents=True, exist_ok=True)
    shutil.copy2(CORE_CSS_SRC, ASSETS_DIR / "themes" / "astra-core.css")
    shutil.copy2(PRESETS_SRC, ASSETS_DIR / "themes" / "presets.json")
    shutil.copy2(RUNTIME_JS_SRC, ASSETS_DIR / "engine" / "astra-runtime.js")
    CONFIG_FILE.write_text(
        json.dumps({"sourceDir": str(PROJECT_ROOT), "updatedAt": time.strftime("%Y-%m-%d %H:%M:%S")}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )


def remove_header_entry(header: dict, rel: str) -> None:
    parts = rel.split("/")
    node = header
    for part in parts[:-1]:
        node = (node.get("files") or {}).get(part)
        if not node:
            return
    (node.get("files") or {}).pop(parts[-1], None)


def build_candidate_asar(source_asar: Path, out_asar: Path, strip_legacy: bool = False) -> None:
    raw, header, base = read_asar(source_asar)
    entries = iter_entries(header)
    blobs = {}
    order = []
    for rel, entry in entries:
        if entry.get("unpacked"):
            continue
        if strip_legacy and rel == "dist/custom-theme-main.js":
            remove_header_entry(header, rel)
            continue
        off = int(entry["offset"])
        blobs[rel] = raw[base + off : base + off + entry["size"]]
        order.append(rel)

    if UTILS_FILE not in blobs:
        raise SystemExit(f"missing {UTILS_FILE} in {source_asar}")
    utils = blobs[UTILS_FILE].decode("utf-8")
    if strip_legacy:
        utils = LEGACY_SNIPPET_RE.sub("", utils)
    utils = ASTRA_SNIPPET_RE.sub("", utils)
    cnt = utils.count(UTILS_ANCHOR)
    if cnt != 1:
        raise SystemExit(f"{UTILS_FILE} anchor count={cnt} (expected 1); refusing to patch")
    utils = utils.replace(UTILS_ANCHOR, UTILS_ANCHOR + UTILS_SNIPPET, 1)
    blobs[UTILS_FILE] = utils.encode("utf-8")

    astra_main_bytes = MAIN_JS_SRC.read_bytes()
    blobs[ASTRA_MAIN_ENTRY] = astra_main_bytes
    if ASTRA_MAIN_ENTRY not in order:
        order.append(ASTRA_MAIN_ENTRY)
        parts = ASTRA_MAIN_ENTRY.split("/")
        node = header
        for part in parts[:-1]:
            node = node["files"].setdefault(part, {"files": {}})
        node["files"][parts[-1]] = {"size": len(astra_main_bytes)}

    # Recompute offsets & integrity
    by_rel = dict(iter_entries(header))
    cursor = 0
    for rel in order:
        blob = blobs[rel]
        entry = by_rel.get(rel)
        if entry is None:
            parts = rel.split("/")
            node = header
            for part in parts[:-1]:
                node = node["files"][part]
            entry = node["files"][parts[-1]]
        entry["size"] = len(blob)
        entry["offset"] = str(cursor)
        entry["integrity"] = integrity_of(blob)
        entry.pop("unpacked", None)
        cursor += len(blob)

    json_bytes = json.dumps(header, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    pickle_header = serialize_pickle_header(json_bytes)
    with open(out_asar, "wb") as fh:
        fh.write(pickle_header)
        for rel in order:
            fh.write(blobs[rel])


def verify_candidate_js(asar_path: Path) -> None:
    node = shutil.which("node")
    if not node:
        raise SystemExit("node executable not found on PATH for JS verification")
    raw, header, base = read_asar(asar_path)
    files = dict(iter_entries(header))
    with tempfile.TemporaryDirectory(prefix="astra_js_chk_") as tmpdir:
        for rel in (UTILS_FILE, ASTRA_MAIN_ENTRY):
            entry = files.get(rel)
            if not entry:
                raise SystemExit(f"missing {rel} in candidate asar")
            off = int(entry["offset"])
            data = raw[base + off : base + off + entry["size"]]
            tmp_file = Path(tmpdir) / Path(rel).name
            tmp_file.write_bytes(data)
            proc = subprocess.run([node, "--check", str(tmp_file)], capture_output=True, text=True, encoding="utf-8")
            if proc.returncode != 0:
                raise SystemExit(f"node --check failed for {rel}: {proc.stderr or proc.stdout}")


def baseline_path_for(version: str, digest: str) -> Path:
    safe_ver = "".join(c if c.isalnum() or c in ".-_" else "_" for c in version)
    return BASELINES_DIR / f"app_{safe_ver}_{digest[:12]}.asar.orig"


def report_check() -> int:
    if not ASAR_PATH.exists():
        raise SystemExit(f"app.asar not found: {ASAR_PATH}")
    ver = read_version()
    info = inspect_asar(ASAR_PATH)
    state = load_state()
    src_cfg = ""
    if CONFIG_FILE.exists():
        try:
            src_cfg = json.loads(CONFIG_FILE.read_text("utf-8")).get("sourceDir", "")
        except Exception:
            src_cfg = "(invalid)"
    print(f"version           : {ver}")
    print(f"app.asar          : {ASAR_PATH}")
    print(f"size              : {info['size']}")
    print(f"entries           : {info['entries']} (unpacked: {info['unpacked']})")
    print(f"astra attach v1   : {info['has_astra_attach']}")
    print(f"astra main blob   : {info['has_astra_main']}")
    print(f"legacy attach v2  : {info['has_legacy_attach']}")
    print(f"legacy main blob  : {info['has_legacy_main']}")
    print(f"anchor count      : {info['anchor_count']}")
    print(f"astra baseline    : {bool(state.get('baseline_path') and Path(state['baseline_path']).exists())}")
    print(f"astra home        : {ASTRA_HOME}")
    print(f"configured source : {src_cfg or str(PROJECT_ROOT)}")
    return 0


def run_dry_run(strip_legacy: bool) -> int:
    if not ASAR_PATH.exists():
        raise SystemExit(f"app.asar not found: {ASAR_PATH}")
    with tempfile.TemporaryDirectory(prefix="astra_dry_") as tmpdir:
        tmp_asar = Path(tmpdir) / "app.asar.candidate"
        build_candidate_asar(ASAR_PATH, tmp_asar, strip_legacy=strip_legacy)
        probs = verify_asar(tmp_asar)
        if probs:
            raise SystemExit(f"dry-run ASAR verification failed: {probs[0]}")
        verify_candidate_js(tmp_asar)
        info = inspect_asar(tmp_asar)
        print(f"[DRY-RUN PASS] strip_legacy={strip_legacy}")
        print(f"  candidate size      : {info['size']}")
        print(f"  candidate entries   : {info['entries']}")
        print(f"  astra attach v1     : {info['has_astra_attach']}")
        print(f"  astra main blob     : {info['has_astra_main']}")
        print(f"  legacy attach v2    : {info['has_legacy_attach']}")
        print(f"  legacy main blob    : {info['has_legacy_main']}")
        print("  integrity & node --check : PASS")
    return 0


def run_apply(force: bool, strip_legacy: bool) -> int:
    for p in (ASAR_PATH, MAIN_JS_SRC, RUNTIME_JS_SRC, CORE_CSS_SRC, PRESETS_SRC):
        if not p.exists():
            raise SystemExit(f"missing required file: {p}")

    sync_assets_and_config()
    version = read_version()
    acquire_lock()
    try:
        state = load_state()
        cur_sha = sha256_file(ASAR_PATH)
        info = inspect_asar(ASAR_PATH)

        if (
            not force
            and info["has_astra_attach"]
            and info["has_astra_main"]
            and state.get("version") == version
            and state.get("patched_sha256") == cur_sha
            and state.get("main_js_sha256") == sha256_file(MAIN_JS_SRC)
            and (not strip_legacy or (not info["has_legacy_attach"] and not info["has_legacy_main"]))
        ):
            print(f"[ensure] ASTRA ENGINE already current (version={version})")
            return 0

        if not info["has_astra_attach"]:
            probs = verify_asar(ASAR_PATH)
            if probs:
                raise SystemExit(f"current app.asar failed integrity check: {probs[0]}")
            baseline = baseline_path_for(version, cur_sha)
            BASELINES_DIR.mkdir(parents=True, exist_ok=True)
            if not baseline.exists() or sha256_file(baseline) != cur_sha:
                tmp_base = baseline.with_suffix(".tmp")
                shutil.copy2(ASAR_PATH, tmp_base)
                os.replace(tmp_base, baseline)
            baseline_sha = cur_sha
        else:
            cand_base = state.get("baseline_path")
            cand_sha = state.get("baseline_sha256")
            if cand_base and cand_sha and Path(cand_base).exists() and sha256_file(Path(cand_base)) == cand_sha:
                baseline = Path(cand_base)
                baseline_sha = cand_sha
            else:
                baseline = ASAR_PATH
                baseline_sha = cur_sha

        tmp_out = RES_DIR / f".app.asar.astra-tmp.{os.getpid()}"
        try:
            build_candidate_asar(baseline, tmp_out, strip_legacy=strip_legacy)
            probs = verify_asar(tmp_out)
            if probs:
                raise SystemExit(f"candidate verification failed: {probs[0]}")
            verify_candidate_js(tmp_out)

            if antigravity_running():
                raise SystemExit(
                    "Antigravity.exe is running; close Antigravity first (or run apply_astra.ps1 -Action apply -RestartAntigravity)"
                )

            if read_version() != version or sha256_file(ASAR_PATH) != cur_sha:
                raise SystemExit("app.asar changed concurrently; aborting safely")

            os.replace(tmp_out, ASAR_PATH)
        finally:
            if tmp_out.exists():
                tmp_out.unlink(missing_ok=True)

        save_state(
            {
                "patcher_version": PATCHER_VERSION,
                "version": version,
                "baseline_path": str(baseline),
                "baseline_sha256": baseline_sha,
                "patched_sha256": sha256_file(ASAR_PATH),
                "main_js_sha256": sha256_file(MAIN_JS_SRC),
                "strip_legacy": strip_legacy,
                "updated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
            }
        )
        print(f"[OK] ASTRA ENGINE v1.0 deployed to {ASAR_PATH} (version={version})")
        return report_check()
    finally:
        release_lock()


def run_restore() -> int:
    version = read_version()
    state = load_state()
    base = state.get("baseline_path")
    base_sha = state.get("baseline_sha256")
    if state.get("version") != version or not base or not Path(base).exists():
        raise SystemExit(f"no same-version pre-Astra baseline found for {version}")
    if base_sha and sha256_file(Path(base)) != base_sha:
        raise SystemExit("stored baseline SHA-256 mismatch; refusing to restore")
    if antigravity_running():
        raise SystemExit("Antigravity.exe is running; close Antigravity first before restoring app.asar")

    tmp_out = RES_DIR / f".app.asar.astra-restore.{os.getpid()}"
    try:
        shutil.copy2(base, tmp_out)
        os.replace(tmp_out, ASAR_PATH)
    finally:
        if tmp_out.exists():
            tmp_out.unlink(missing_ok=True)
    print(f"[OK] Restored pre-Astra baseline for {version} from {base}")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="ASTRA ENGINE v1.0 Standalone Antigravity ASAR Patcher")
    ap.add_argument("--install-dir", help="Explicit Antigravity install directory")
    ap.add_argument("--strip-legacy", action="store_true", help="Also strip legacy custom-theme-main hook & blob")
    group = ap.add_mutually_exclusive_group()
    group.add_argument("--check", action="store_true", help="Inspect current app.asar and Astra Engine state")
    group.add_argument("--sync-assets", action="store_true", help="Sync fallback assets and config.json without touching app.asar")
    group.add_argument("--dry-run", action="store_true", help="Build and verify candidate app.asar in temp without touching disk")
    group.add_argument("--apply", action="store_true", help="Patch app.asar with standalone Astra Engine")
    group.add_argument("--ensure", action="store_true", help="Patch only if missing or updated")
    group.add_argument("--restore", action="store_true", help="Restore pre-Astra baseline app.asar")
    args = ap.parse_args()

    configure_install_dir(args.install_dir)

    if args.sync_assets:
        sync_assets_and_config()
        print(f"[OK] Synced fallback assets to {ASSETS_DIR} and sourceDir={PROJECT_ROOT}")
        return 0
    if args.dry_run:
        return run_dry_run(strip_legacy=args.strip_legacy)
    if args.apply:
        return run_apply(force=True, strip_legacy=args.strip_legacy)
    if args.ensure:
        return run_apply(force=False, strip_legacy=args.strip_legacy)
    if args.restore:
        return run_restore()
    return report_check()


if __name__ == "__main__":
    raise SystemExit(main())
