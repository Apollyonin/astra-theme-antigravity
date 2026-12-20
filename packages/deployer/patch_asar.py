#!/usr/bin/env python3
"""
AD ASTRA v1.3.2.4 // Lossless Antigravity ASAR Deployer
--------------------------------------------------
Manages official ASAR baseline archival, integrity verification, atomic overlay
injection, upgrade detection, and lossless --restore.

Default runtime home: ~/.gemini/antigravity/ad-astra/
  - deploy.json    (build/asset metadata; NEVER touches user config.json)
  - state.json     (baseline & patch verification state)
  - baselines/     (untouched official app.asar archives)
  - assets/        (offline fallback overlay.js & overlay.css)

Usage:
  python packages/deployer/patch_asar.py --check
  python packages/deployer/patch_asar.py --sync-assets
  python packages/deployer/patch_asar.py --dry-run
  python packages/deployer/patch_asar.py --apply
  python packages/deployer/patch_asar.py --ensure
  python packages/deployer/patch_asar.py --restore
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
from dataclasses import dataclass
from pathlib import Path

DEPLOYER_DIR = Path(__file__).resolve().parent
REPO_ROOT = DEPLOYER_DIR.parent.parent
OVERLAY_DIST_DIR = REPO_ROOT / "packages" / "host-overlay" / "dist"
OVERLAY_JS_SRC = OVERLAY_DIST_DIR / "overlay.js"
OVERLAY_CSS_SRC = OVERLAY_DIST_DIR / "overlay.css"
MAIN_JS_SRC = DEPLOYER_DIR / "ad-astra-main.js"

V3_MAIN_ENTRY = "dist/ad-astra-main.js"
V1_MAIN_ENTRY = "dist/astra-engine-main.js"
V2_MAIN_ENTRY = "dist/custom-theme-main.js"
UTILS_FILE = "dist/utils.js"

MARK_V3 = "ad-astra-overlay-v3"
MARK_V1 = "astra-engine-attach-v1"
MARK_V2 = "agy-theme-attach-v2"
PATCHER_VERSION = 3

UTILS_ANCHOR = "    registerWindowWebContents(win, hubContents);\n"
V3_SNIPPET = (
    f"    // [{MARK_V3}] Ad Astra v3.0 decoupled overlay mount; must run before loadURL()\n"
    "    try {\n"
    "        require('./ad-astra-main').attach(hubContents);\n"
    "    } catch (error) {\n"
    "        console.error('[ad-astra] attach error:', error && error.message);\n"
    "    }\n"
)

V3_SNIPPET_RE = re.compile(
    r"    // \[ad-astra-overlay-v3\].*?\n    try \{\n        require\('./ad-astra-main'\)\.attach\(hubContents\);\n    \} catch \(error\) \{\n        console\.error\('\[ad-astra\] attach error:', error && error\.message\);\n    \}\n",
    re.DOTALL,
)
V1_SNIPPET_RE = re.compile(
    r"    // \[astra-engine-attach-v1\].*?\n    try \{\n        require\('./astra-engine-main'\)\.attach\(hubContents\);\n    \} catch \(error\) \{\n        console\.error\('\[astra-engine\] attach error:', error && error\.message\);\n    \}\n",
    re.DOTALL,
)
V2_SNIPPET_RE = re.compile(
    r"    // \[agy-theme-attach-v2\].*?\n    try \{\n        require\('./custom-theme-main'\)\.attach\(hubContents\);\n    \} catch \(error\) \{\n        console\.error\('\[agy-theme\] attach error:', error && error\.message\);\n    \}\n",
    re.DOTALL,
)


def _ci_child(parent: Path, name: str) -> Path | None:
    """Return parent/name, matching the directory name case-insensitively."""
    direct = parent / name
    if direct.exists():
        return direct
    try:
        target = name.lower()
        for entry in parent.iterdir():
            if entry.name.lower() == target:
                return entry
    except OSError:
        return None
    return None


def _app_bundle_ancestor(path: Path) -> Path | None:
    try:
        resolved = path.expanduser().resolve()
    except OSError:
        resolved = path.expanduser().absolute()
    for part in (resolved, *resolved.parents):
        if part.name.lower().endswith(".app"):
            return part
    return None


def _real_path(path: Path) -> Path | None:
    """Resolve symlinks without requiring the path to exist."""
    try:
        return Path(os.path.realpath(path))
    except OSError:
        return None


@dataclass(frozen=True)
class InstallLayout:
    install_dir: Path          # directory containing Resources ("Contents" on macOS)
    resources_dir: Path
    asar_path: Path
    app_bundle: Path | None
    read_only: bool


def resolve_install_layout(path: Path | str) -> InstallLayout:
    """Resolve .app, Contents, Resources, install root or app.asar paths.

    macOS ships Antigravity as ``Antigravity.app/Contents/Resources``. The path
    handed to the deployer may be any of those levels (including through
    ``ANTIGRAVITY_INSTALL_DIR``), so resolve the layout before touching files.
    Directories are matched case-insensitively because the official bundle uses
    capitalised names while older Windows paths used lowercase ``resources``.

    Read-only detection checks the logical path, the resources directory, the
    archive and their realpaths. Any of them resolving into a ``.app`` bundle
    makes the layout read-only. On macOS regular install writes are disabled
    outright: the supported route is a signed copy in the user directory.
    """
    root = Path(path).expanduser()
    try:
        root = root.resolve()
    except OSError:
        root = root.absolute()

    base = root.name.lower()
    resources: Path | None = None
    install_dir = root

    if base == "app.asar":
        resources = root.parent
        install_dir = resources.parent
    elif base.endswith(".app"):
        contents = _ci_child(root, "Contents")
        if contents is not None:
            install_dir = contents
            resources = _ci_child(contents, "Resources")
    elif base == "contents":
        install_dir = root
        resources = _ci_child(root, "Resources")
    elif base == "resources":
        resources = root
        install_dir = root.parent
    else:
        resources = _ci_child(root, "resources")
        if resources is None:
            contents = _ci_child(root, "Contents")
            if contents is not None:
                install_dir = contents
                resources = _ci_child(contents, "Resources")

    if resources is None:
        resources = install_dir / "Resources" if install_dir != root else root / "resources"
    asar = _ci_child(resources, "app.asar") or (resources / "app.asar")

    # Inspect both the logical paths and their realpaths: a custom directory may
    # be a symlink (or contain a resources symlink) that points into a signed
    # .app bundle, and writing through it would corrupt that bundle.
    app_bundle: Path | None = None
    for candidate in (install_dir, resources, asar):
        app_bundle = _app_bundle_ancestor(candidate)
        if app_bundle is not None:
            break
        real = _real_path(candidate)
        if real is not None:
            app_bundle = _app_bundle_ancestor(real)
            if app_bundle is not None:
                break
    read_only = app_bundle is not None or sys.platform == "darwin"
    return InstallLayout(
        install_dir=install_dir,
        resources_dir=resources,
        asar_path=asar,
        app_bundle=app_bundle,
        read_only=read_only,
    )


def detect_install_dir(explicit: str | None = None) -> Path:
    if explicit:
        return resolve_install_layout(explicit).install_dir
    env_dir = os.environ.get("ANTIGRAVITY_INSTALL_DIR", "").strip()
    if env_dir and Path(env_dir).expanduser().exists():
        return resolve_install_layout(env_dir).install_dir
    local_app = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
    prog_files = os.environ.get("ProgramFiles")
    candidates = [
        Path(local_app) / "Programs" / "antigravity",
        Path(local_app) / "Programs" / "Antigravity",
    ]
    if prog_files:
        candidates.append(Path(prog_files) / "Antigravity")
    candidates.extend(
        [
            Path("/Applications/Antigravity.app"),
            Path.home() / "Applications" / "Antigravity.app",
        ]
    )
    for c in candidates:
        layout = resolve_install_layout(c)
        if layout.asar_path.exists():
            return layout.install_dir
    return resolve_install_layout(candidates[0]).install_dir


def read_only_refusal(layout: InstallLayout, action: str) -> str:
    bundle = layout.app_bundle or layout.install_dir
    if layout.app_bundle is not None:
        en_reason = f"inside a macOS .app bundle: {bundle}"
        zh_reason = f"macOS .app 应用包内：{bundle}"
    else:
        en_reason = (
            f"regular app.asar writes are disabled on macOS: {bundle}\n"
            "The supported flow is a signed copy in your home directory, not an install-directory patch"
        )
        zh_reason = (
            f"macOS 已禁用常规 app.asar 写入：{bundle}\n"
            "受支持的方式是在用户目录构建并签名副本，而不是直接修改安装目录"
        )
    return (
        f"[BLOCKED] Refusing to {action} {en_reason}\n"
        "Ad Astra keeps signed .app bundles read-only; writing app.asar would break the "
        "ASAR integrity hash and the code signature.\n"
        "Build a signed user-directory copy instead:\n"
        "  python packages/deployer/macos_offline_build.py --source <official.app> --dest ~/Applications/<name>.app\n"
        f"[已阻止] 拒绝执行 {action}：{zh_reason}\n"
        "Ad Astra 不会写入 macOS 官方 .app 应用包（会破坏 ASAR 完整性与代码签名）。\n"
        "请改用离线构建工具，在用户目录生成并签名一份全新副本。"
    )



def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while chunk := fh.read(1048576):
            h.update(chunk)
    return h.hexdigest()


def replace_with_retry(src: Path, dst: Path, timeout_s: float = 8.0) -> None:
    """os.replace that tolerates Windows sharing violations while Antigravity exits.

    A fast close+reopen can keep the archive handle alive for a moment after the
    process list looks empty; retrying avoids a spurious PermissionError.
    """
    deadline = time.time() + timeout_s
    while True:
        try:
            os.replace(src, dst)
            return
        except PermissionError:
            if time.time() >= deadline:
                raise
            time.sleep(0.15)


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


def read_version(install_dir: Path, asar_path: Path) -> str:
    shell_ver = "unknown"
    resources = _ci_child(install_dir, "Resources") or (install_dir / "Resources")
    for version_file in (
        install_dir / "version",
        resources / "version",
        install_dir.parent / "version",
    ):
        try:
            if version_file.exists():
                v = version_file.read_text("utf-8", errors="replace").strip()
                if v:
                    shell_ver = v
                    break
        except OSError:
            continue
    app_ver = None
    try:
        raw, header, base = read_asar(asar_path)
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


def verify_asar(path: Path, res_dir: Path | None = None,
                baseline_missing: dict | None = None) -> list[str]:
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

    if res_dir is not None:
        unchanged_missing = []
        for rel, entry in entries:
            if entry.get("unpacked"):
                disk = res_dir / "app.asar.unpacked" / rel.replace("/", os.sep)
                if not disk.is_file():
                    if baseline_missing and baseline_missing.get(rel) == entry:
                        unchanged_missing.append(rel)
                        continue
                    problems.append(f"{rel}: unpacked file missing on disk")
        if unchanged_missing:
            print(f"[WARN] {len(unchanged_missing)} unpacked files already missing with unchanged metadata "
                  f"(first: {unchanged_missing[0]})")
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
        "has_v3_attach": MARK_V3 in utils,
        "has_external_loader": "EXTERNAL_MAIN_FILE" in text_of(V3_MAIN_ENTRY),
        "has_v3_main": V3_MAIN_ENTRY in files,
        "has_v1_attach": MARK_V1 in utils,
        "has_v1_main": V1_MAIN_ENTRY in files,
        "has_v2_attach": MARK_V2 in utils,
        "has_v2_main": V2_MAIN_ENTRY in files,
        "anchor_count": utils.count(UTILS_ANCHOR),
    }


def is_clean_official_asar(info: dict) -> bool:
    return not (
        info["has_v3_attach"]
        or info["has_v3_main"]
        or info["has_v1_attach"]
        or info["has_v1_main"]
        or info["has_v2_attach"]
        or info["has_v2_main"]
    )


def antigravity_running(install_dir: Path | None = None) -> bool:
    if sys.platform != "win32":
        return False
    try:
        ps_cmd = (
            "Get-CimInstance Win32_Process -Filter \"Name='Antigravity.exe'\" | "
            "Where-Object { $_.CommandLine -notlike '*--import=*' } | "
            "Select-Object -ExpandProperty ExecutablePath"
        )
        out = (
            subprocess.check_output(
                ["powershell", "-NoProfile", "-Command", ps_cmd],
                stderr=subprocess.DEVNULL,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            .decode("utf-8", "replace")
            .strip()
        )
        if not out:
            return False
        if install_dir is None:
            return True
        target_root = str(install_dir.resolve()).lower()
        for line in out.splitlines():
            exe = line.strip()
            if exe and str(Path(exe).resolve().parent).lower() == target_root:
                return True
        return False
    except Exception:
        return False


def remove_header_entry(header: dict, rel: str) -> None:
    parts = rel.split("/")
    node = header
    for part in parts[:-1]:
        node = (node.get("files") or {}).get(part)
        if not node:
            return
    (node.get("files") or {}).pop(parts[-1], None)


def build_candidate_asar(source_asar: Path, out_asar: Path, strip_legacy: bool = True,
                         *, res_dir: Path | None = None) -> dict:
    baseline_missing = {}
    raw, header, base = read_asar(source_asar)
    entries = iter_entries(header)
    blobs = {}
    order = []
    for rel, entry in entries:
        if entry.get("unpacked"):
            if res_dir is not None and not (res_dir / "app.asar.unpacked" / rel).exists():
                baseline_missing[rel] = entry.copy()
            continue
        if strip_legacy and rel in (V1_MAIN_ENTRY, V2_MAIN_ENTRY):
            remove_header_entry(header, rel)
            continue
        off = int(entry["offset"])
        blobs[rel] = raw[base + off : base + off + entry["size"]]
        order.append(rel)

    if UTILS_FILE not in blobs:
        raise SystemExit(f"missing {UTILS_FILE} in {source_asar}")
    utils = blobs[UTILS_FILE].decode("utf-8")
    if strip_legacy:
        utils = V1_SNIPPET_RE.sub("", utils)
        utils = V2_SNIPPET_RE.sub("", utils)
    utils = V3_SNIPPET_RE.sub("", utils)

    cnt = utils.count(UTILS_ANCHOR)
    if cnt != 1:
        raise SystemExit(f"{UTILS_FILE} anchor count={cnt} (expected 1); refusing to patch")
    utils = utils.replace(UTILS_ANCHOR, UTILS_ANCHOR + V3_SNIPPET, 1)
    blobs[UTILS_FILE] = utils.encode("utf-8")

    main_bytes = MAIN_JS_SRC.read_bytes()
    blobs[V3_MAIN_ENTRY] = main_bytes
    if V3_MAIN_ENTRY not in order:
        order.append(V3_MAIN_ENTRY)
        parts = V3_MAIN_ENTRY.split("/")
        node = header
        for part in parts[:-1]:
            node = node["files"].setdefault(part, {"files": {}})
        node["files"][parts[-1]] = {"size": len(main_bytes)}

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
    return baseline_missing


def verify_candidate_js(asar_path: Path) -> None:
    node = shutil.which("node")
    if not node:
        raise SystemExit("node executable not found on PATH for JS verification")
    raw, header, base = read_asar(asar_path)
    files = dict(iter_entries(header))
    with tempfile.TemporaryDirectory(prefix="astra_v3_js_") as tmpdir:
        for rel in (UTILS_FILE, V3_MAIN_ENTRY):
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


class AstraDeployer:
    def __init__(self, install_dir: Path, home_dir: Path) -> None:
        self.layout = resolve_install_layout(install_dir)
        self.install_dir = self.layout.install_dir
        self.res_dir = self.layout.resources_dir
        self.asar_path = self.layout.asar_path
        self.home_dir = home_dir
        self.baselines_dir = home_dir / "baselines"
        self.assets_dir = home_dir / "assets"
        self.deploy_file = home_dir / "deploy.json"
        self.state_file = home_dir / "state.json"
        self.lock_file = home_dir / "patch.lock"
        self.staged_dir = home_dir / "staged"
        self.staged_pending_file = self.staged_dir / "pending.json"
        self.staged_status_file = self.staged_dir / "swap.status.json"
        self.legacy_state_file = Path.home() / ".gemini" / "antigravity" / "astra_engine" / "state.json"

    def ensure_writable(self, action: str) -> None:
        if self.layout.read_only:
            raise SystemExit(read_only_refusal(self.layout, action))

    def acquire_lock(self, timeout_s: float = 5.0) -> None:
        self.home_dir.mkdir(parents=True, exist_ok=True)
        deadline = time.time() + timeout_s
        while True:
            try:
                fd = os.open(str(self.lock_file), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
                os.write(fd, str(os.getpid()).encode("ascii"))
                os.close(fd)
                return
            except FileExistsError:
                try:
                    if time.time() - self.lock_file.stat().st_mtime > 30:
                        self.lock_file.unlink(missing_ok=True)
                        continue
                except OSError:
                    pass
                if time.time() >= deadline:
                    raise SystemExit("another patch_asar process holds the lock")
                time.sleep(0.1)

    def release_lock(self) -> None:
        self.lock_file.unlink(missing_ok=True)

    def load_json(self, path: Path) -> dict:
        if not path.exists():
            return {}
        try:
            return json.loads(path.read_text("utf-8"))
        except Exception:
            return {}

    def save_json_atomic(self, path: Path, payload: dict) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stage:
            tmp = Path(stage.name)
        try:
            tmp.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)

    def sync_assets_and_deploy(self) -> None:
        for src in (OVERLAY_JS_SRC, OVERLAY_CSS_SRC, MAIN_JS_SRC):
            if not src.exists():
                raise SystemExit(f"missing built overlay asset: {src} (run `npm run build` first)")
        self.assets_dir.mkdir(parents=True, exist_ok=True)
        for src in (OVERLAY_JS_SRC, OVERLAY_CSS_SRC, MAIN_JS_SRC):
            dest = (self.home_dir if src == MAIN_JS_SRC else self.assets_dir) / src.name
            with tempfile.NamedTemporaryFile(dir=dest.parent, delete=False) as tmp:
                tmp_path = Path(tmp.name)
            try:
                shutil.copy2(src, tmp_path)
                if sha256_file(src) != sha256_file(tmp_path):
                    raise SystemExit(f"asset copy verification failed: {src}")
                os.replace(tmp_path, dest)
            finally:
                tmp_path.unlink(missing_ok=True)
        version = json.loads((REPO_ROOT / "package.json").read_text("utf-8"))["version"]
        self.save_json_atomic(
            self.deploy_file,
            {
                "schemaVersion": 1,
                "version": version.replace("-beta.", "."),
                "mainJsSynced": True,
                "overlayDistDir": str(OVERLAY_DIST_DIR),
                "fallbackAssetsDir": str(self.assets_dir),
                "overlayJsSha256": sha256_file(OVERLAY_JS_SRC),
                "overlayCssSha256": sha256_file(OVERLAY_CSS_SRC),
                "updatedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
            },
        )

    def baseline_path_for(self, version: str, digest: str) -> Path:
        safe_ver = "".join(c if c.isalnum() or c in ".-_" else "_" for c in version)
        return self.baselines_dir / f"app_{safe_ver}_{digest[:12]}.asar.orig"

    def resolve_clean_baseline(self, version: str, cur_sha: str, cur_info: dict) -> tuple[Path, str]:
        if is_clean_official_asar(cur_info):
            # Check packed integrity here. Compare unpacked files against the selected source at build time.
            probs = verify_asar(self.asar_path)
            if probs:
                raise SystemExit(f"current app.asar failed integrity check: {probs[0]}")
            baseline = self.baseline_path_for(version, cur_sha)
            self.baselines_dir.mkdir(parents=True, exist_ok=True)
            if not baseline.exists() or sha256_file(baseline) != cur_sha:
                tmp_base = baseline.with_suffix(".tmp")
                shutil.copy2(self.asar_path, tmp_base)
                os.replace(tmp_base, baseline)
            return baseline, cur_sha

        for candidate_state_file in (self.state_file, self.legacy_state_file):
            st = self.load_json(candidate_state_file)
            if st.get("version") != version:
                continue
            cand_path_str = st.get("baseline_path")
            cand_sha = st.get("baseline_sha256")
            if not cand_path_str or not cand_sha:
                continue
            cand_path = Path(cand_path_str)
            if not cand_path.exists() or sha256_file(cand_path) != cand_sha:
                continue
            if not is_clean_official_asar(inspect_asar(cand_path)):
                continue

            dest = self.baseline_path_for(version, cand_sha)
            if cand_path.resolve() != dest.resolve():
                self.baselines_dir.mkdir(parents=True, exist_ok=True)
                if not dest.exists() or sha256_file(dest) != cand_sha:
                    tmp_base = dest.with_suffix(".tmp")
                    shutil.copy2(cand_path, tmp_base)
                    os.replace(tmp_base, dest)
            return dest, cand_sha

        raise SystemExit(
            f"app.asar (version={version}) is already patched, and no clean official baseline was found. "
            "Restore official app.asar first before applying v3."
        )

    def check(self) -> int:
        if not self.asar_path.exists():
            raise SystemExit(f"app.asar not found: {self.asar_path}")
        ver = read_version(self.install_dir, self.asar_path)
        info = inspect_asar(self.asar_path)
        state = self.load_json(self.state_file)
        deploy = self.load_json(self.deploy_file)

        safe_ver = "".join(c if c.isalnum() or c in ".-_" else "_" for c in ver)
        has_v3_baseline = bool(
            (state.get("version") == ver and state.get("baseline_path") and Path(state["baseline_path"]).exists())
            or (self.baselines_dir.exists() and any(self.baselines_dir.glob(f"app_{safe_ver}_*.asar.orig")))
        )
        legacy_state = self.load_json(self.legacy_state_file)
        has_legacy_baseline = bool(
            legacy_state.get("version") == ver
            and legacy_state.get("baseline_path")
            and Path(legacy_state["baseline_path"]).exists()
        )
        staged_pending = self.load_json(self.staged_pending_file)
        staged_status = self.load_json(self.staged_status_file)
        if staged_pending:
            pending_target = staged_pending.get("asarPath")
            stale_read_only = False
            if isinstance(pending_target, str) and pending_target.strip():
                try:
                    stale_read_only = resolve_install_layout(pending_target).read_only
                except Exception:
                    stale_read_only = False
            if stale_read_only:
                staged_line = "stale (read-only .app; ignored, Studio clears it)"
            else:
                staged_line = (
                    f"yes (attempts={staged_status.get('attempt', 0)}, "
                    f"worker={staged_status.get('phase', 'unknown')})"
                )
        else:
            staged_line = "no"

        print(f"version           : {ver}")
        print(f"app.asar          : {self.asar_path}")
        if self.layout.read_only:
            reason = (
                "macOS .app bundle; official app is never modified"
                if self.layout.app_bundle is not None
                else "macOS regular install writes are disabled; use the signed-copy builder"
            )
            print(f"write mode        : read-only ({reason})")
        else:
            print("write mode        : writable")
        print(f"size              : {info['size']}")
        print(f"entries           : {info['entries']} (unpacked: {info['unpacked']})")
        print(f"v3 attach         : {info['has_v3_attach']}")
        print(f"v3 main blob      : {info['has_v3_main']}")
        print(f"legacy v1 attach  : {info['has_v1_attach']}")
        print(f"legacy v2 attach  : {info['has_v2_attach']}")
        print(f"anchor count      : {info['anchor_count']}")
        print(f"v3 baseline       : {has_v3_baseline}")
        print(f"legacy baseline   : {has_legacy_baseline}")
        print(f"staged swap       : {staged_line}")
        print(f"ad-astra home     : {self.home_dir}")
        print(f"overlay dist      : {deploy.get('overlayDistDir') or str(OVERLAY_DIST_DIR)}")
        return 0

    def dry_run(self, strip_legacy: bool) -> int:
        if not self.asar_path.exists():
            raise SystemExit(f"app.asar not found: {self.asar_path}")
        if not MAIN_JS_SRC.exists():
            raise SystemExit(f"missing {MAIN_JS_SRC}")
        ver = read_version(self.install_dir, self.asar_path)
        cur_sha = sha256_file(self.asar_path)
        cur_info = inspect_asar(self.asar_path)
        source_asar, _ = self.resolve_clean_baseline(ver, cur_sha, cur_info)

        with tempfile.TemporaryDirectory(prefix="astra_v3_dry_") as tmpdir:
            tmp_asar = Path(tmpdir) / "app.asar.candidate"
            missing = build_candidate_asar(source_asar, tmp_asar, strip_legacy=strip_legacy, res_dir=self.res_dir)
            probs = verify_asar(tmp_asar, self.res_dir, missing)
            if probs:
                raise SystemExit(f"dry-run ASAR verification failed: {probs[0]}")
            verify_candidate_js(tmp_asar)
            info = inspect_asar(tmp_asar)
            print(f"[DRY-RUN PASS] strip_legacy={strip_legacy}")
            print(f"  source baseline     : {source_asar}")
            print(f"  candidate size      : {info['size']}")
            print(f"  candidate entries   : {info['entries']}")
            print(f"  v3 attach           : {info['has_v3_attach']}")
            print(f"  v3 main blob        : {info['has_v3_main']}")
            print(f"  legacy v1 attach    : {info['has_v1_attach']}")
            print(f"  legacy v1 main      : {info['has_v1_main']}")
            print("  integrity & node --check : PASS")
        return 0

    def apply(self, force: bool, strip_legacy: bool) -> int:
        self.ensure_writable("apply the Ad Astra overlay")
        for p in (self.asar_path, MAIN_JS_SRC, OVERLAY_JS_SRC, OVERLAY_CSS_SRC):
            if not p.exists():
                raise SystemExit(f"missing required file: {p}")

        self.sync_assets_and_deploy()
        version = read_version(self.install_dir, self.asar_path)
        self.acquire_lock()
        try:
            state = self.load_json(self.state_file)
            cur_sha = sha256_file(self.asar_path)
            info = inspect_asar(self.asar_path)

            if (
                not force
                and info["has_v3_attach"]
                and info["has_v3_main"]
                and state.get("version") == version
                and state.get("patched_sha256") == cur_sha
                and (info["has_external_loader"] or state.get("main_js_sha256") == sha256_file(MAIN_JS_SRC))
                and (not strip_legacy or (not info["has_v1_attach"] and not info["has_v1_main"]))
            ):
                print(f"[ensure] Ad Astra v1.3.2.4 already current (version={version})")
                return 0

            baseline, baseline_sha = self.resolve_clean_baseline(version, cur_sha, info)
            tmp_out = self.res_dir / f".app.asar.astra-v3.{os.getpid()}"
            try:
                missing = build_candidate_asar(baseline, tmp_out, strip_legacy=strip_legacy, res_dir=self.res_dir)
                probs = verify_asar(tmp_out, self.res_dir, missing)
                if probs:
                    raise SystemExit(f"candidate verification failed: {probs[0]}")
                verify_candidate_js(tmp_out)

                if antigravity_running(self.install_dir):
                    raise SystemExit(
                        "Antigravity.exe is running; close Antigravity first (or use apply_astra.ps1 -Action apply -RestartAntigravity)"
                    )

                if read_version(self.install_dir, self.asar_path) != version or sha256_file(self.asar_path) != cur_sha:
                    raise SystemExit("app.asar changed concurrently; aborting safely")

                replace_with_retry(tmp_out, self.asar_path)
            finally:
                if tmp_out.exists():
                    tmp_out.unlink(missing_ok=True)

            self.save_json_atomic(
                self.state_file,
                {
                    "patcher_version": PATCHER_VERSION,
                    "version": version,
                    "baseline_path": str(baseline),
                    "baseline_sha256": baseline_sha,
                    "patched_sha256": sha256_file(self.asar_path),
                    "main_js_sha256": sha256_file(MAIN_JS_SRC),
                    "strip_legacy": strip_legacy,
                    "updated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
                },
            )
            print(f"[OK] Ad Astra v1.3.2.4 deployed to {self.asar_path} (version={version})")
            return self.check()
        finally:
            self.release_lock()

    def restore(self) -> int:
        self.ensure_writable("restore app.asar")
        if not self.asar_path.exists():
            raise SystemExit(f"app.asar not found: {self.asar_path}")
        version = read_version(self.install_dir, self.asar_path)
        state = self.load_json(self.state_file)
        base = state.get("baseline_path")
        base_sha = state.get("baseline_sha256")
        if state.get("version") != version or not base or not Path(base).exists():
            raise SystemExit(f"no same-version official baseline found for {version}")
        if base_sha and sha256_file(Path(base)) != base_sha:
            raise SystemExit("stored baseline SHA-256 mismatch; refusing to restore")
        if antigravity_running(self.install_dir):
            raise SystemExit("Antigravity.exe is running; close Antigravity first before restoring app.asar")

        tmp_out = self.res_dir / f".app.asar.astra-restore.{os.getpid()}"
        try:
            shutil.copy2(base, tmp_out)
            replace_with_retry(tmp_out, self.asar_path)
        finally:
            if tmp_out.exists():
                tmp_out.unlink(missing_ok=True)
        print(f"[OK] Restored official baseline for {version} from {base}")
        return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="Ad Astra v1.3.2.4 Lossless Antigravity ASAR Deployer")
    ap.add_argument("--install-dir", help="Explicit Antigravity install directory")
    ap.add_argument("--home-dir", help="Explicit Ad Astra runtime home directory (for testing)")
    ap.add_argument("--keep-legacy", action="store_true", help="Keep legacy v1/v2 attach hooks if present")
    group = ap.add_mutually_exclusive_group()
    group.add_argument("--check", action="store_true", help="Inspect current app.asar and Ad Astra state")
    group.add_argument("--sync-assets", action="store_true", help="Sync built overlay assets & deploy.json")
    group.add_argument("--dry-run", action="store_true", help="Build and verify candidate app.asar in temp")
    group.add_argument("--apply", action="store_true", help="Inject Ad Astra v1.3.2.4 into app.asar")
    group.add_argument("--ensure", action="store_true", help="Inject only if missing or updated")
    group.add_argument("--restore", action="store_true", help="Restore official baseline app.asar")
    args = ap.parse_args()

    install_dir = detect_install_dir(args.install_dir)
    home_dir = Path(args.home_dir).resolve() if args.home_dir else (Path.home() / ".gemini" / "antigravity" / "ad-astra")
    deployer = AstraDeployer(install_dir, home_dir)
    strip_legacy = not args.keep_legacy

    if args.sync_assets:
        deployer.sync_assets_and_deploy()
        print(f"[OK] Synced overlay assets to {deployer.assets_dir} and updated {deployer.deploy_file}")
        return 0
    if args.dry_run:
        return deployer.dry_run(strip_legacy=strip_legacy)
    if args.apply:
        return deployer.apply(force=True, strip_legacy=strip_legacy)
    if args.ensure:
        return deployer.apply(force=False, strip_legacy=strip_legacy)
    if args.restore:
        return deployer.restore()
    return deployer.check()


if __name__ == "__main__":
    raise SystemExit(main())
