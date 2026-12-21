#!/usr/bin/env python3
"""Build the portable macOS runtime-loader bundle.

The bundle is a plain zip that never touches a user's Antigravity.app: it ships
the loader, the packaged overlay assets, a sample theme and documentation, and
is meant to be unpacked next to the app rather than installed into it.

Usage:
    python packages/deployer/pack_runtime_loader.py
    python packages/deployer/pack_runtime_loader.py --out dist --version 1.3.1.4
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import stat as stat_module
import sys
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
LOADER_DIR = Path(__file__).resolve().parent / "runtime_loader"
OVERLAY_DIST = REPO_ROOT / "packages" / "host-overlay" / "dist"

PKG_VERSION_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)(?:[.-]beta[.-](\d+))?$")
OVERLAY_VERSION_RE = re.compile(
    r'version\s*:\s*["\'](\d+\.\d+\.\d+(?:\.\d+)?)["\']\s*,\s*brand\s*:\s*["\']Ad Astra["\']'
)

# name -> (source, archive relative path, is_executable)
def build_manifest(bundle_dir: str) -> list[tuple[Path, str, bool]]:
    return [
        (LOADER_DIR / "astra-runtime-loader.mjs", f"{bundle_dir}/astra-runtime-loader.mjs", False),
        (LOADER_DIR / "astra-runtime-core.mjs", f"{bundle_dir}/astra-runtime-core.mjs", False),
        (LOADER_DIR / "Ad Astra Runtime.command", f"{bundle_dir}/Ad Astra Runtime.command", True),
        (LOADER_DIR / "install-launchagent.sh", f"{bundle_dir}/install-launchagent.sh", True),
        (LOADER_DIR / "theme.json", f"{bundle_dir}/theme.json", False),
        (LOADER_DIR / "README.md", f"{bundle_dir}/README.md", False),
        (LOADER_DIR / "README.en.md", f"{bundle_dir}/README.en.md", False),
        (OVERLAY_DIST / "overlay.js", f"{bundle_dir}/assets/overlay.js", False),
        (OVERLAY_DIST / "overlay.css", f"{bundle_dir}/assets/overlay.css", False),
    ]


def read_display_version() -> str:
    """Derive the four-segment display version from the root package.json."""
    pkg = json.loads((REPO_ROOT / "package.json").read_text(encoding="utf-8"))
    raw = str(pkg.get("version", "")).strip()
    match = PKG_VERSION_RE.match(raw)
    if not match:
        raise SystemExit(f"Invalid root version in package.json: {raw!r}")
    major, minor, patch = match.group(1), match.group(2), match.group(3)
    beta = int(match.group(4) or 0)
    return f"{major}.{minor}.{patch}.{beta}" if beta > 0 else f"{major}.{minor}.{patch}"


def assert_regular_file(path: Path, label: str) -> None:
    try:
        stat = path.lstat()
    except FileNotFoundError as exc:
        raise SystemExit(f"Missing {label}: {path}") from exc
    if path.is_symlink():
        raise SystemExit(f"Refusing symlinked {label}: {path}")
    if not stat_module.S_ISREG(stat.st_mode):
        raise SystemExit(f"{label} is not a regular file: {path}")
    if stat.st_size == 0:
        raise SystemExit(f"{label} is empty: {path}")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_member(archive: zipfile.ZipFile, data: bytes, name: str, executable: bool) -> None:
    info = zipfile.ZipInfo(name, date_time=(2020, 1, 1, 0, 0, 0))
    info.compress_type = zipfile.ZIP_DEFLATED
    info.create_system = 3  # unix, so the mode bits are honoured on extraction
    info.external_attr = ((0o755 if executable else 0o644) | 0o100000) << 16
    archive.writestr(info, data)


def verify_overlay_version(overlay_js: bytes, expected_display: str) -> None:
    """Fail closed when packages/host-overlay/dist/overlay.js is stale."""
    text = overlay_js.decode("utf-8", errors="ignore")
    match = OVERLAY_VERSION_RE.search(text)
    if not match:
        raise SystemExit(
            "Could not detect embedded version in overlay.js; rebuild with `npm run build:overlay`."
        )
    actual = match.group(1)
    if actual != expected_display:
        raise SystemExit(
            f"Stale overlay.js version: found {actual}, expected {expected_display}. "
            "Run `npm run build:overlay` before packing."
        )


def build(out_dir: Path, version: str | None) -> Path:
    display = version or read_display_version()
    if not re.fullmatch(r"\d+\.\d+\.\d+\.\d+", display):
        raise SystemExit(f"Invalid display version: {display!r} (expected X.Y.Z.N)")

    bundle_name = f"ad-astra-runtime-loader-v{display}-beta"
    zip_path = out_dir / f"{bundle_name}-macos.zip"

    manifest = build_manifest(bundle_name)
    for source, _, _ in manifest:
        assert_regular_file(source, "loader input")

    if version is None:
        verify_overlay_version((OVERLAY_DIST / "overlay.js").read_bytes(), display)

    payload: list[tuple[str, bytes, bool]] = []
    for source, arcname, executable in manifest:
        payload.append((arcname, source.read_bytes(), executable))
    payload.append((f"{bundle_name}/VERSION", f"{display}\n".encode("utf-8"), False))

    sums = "\n".join(
        f"{hashlib.sha256(data).hexdigest()}  {arcname.removeprefix(bundle_name + '/')}"
        for arcname, data, _ in payload
    )
    payload.append((f"{bundle_name}/SHA256SUMS", (sums + "\n").encode("utf-8"), False))

    out_dir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for arcname, data, executable in payload:
            write_member(archive, data, arcname, executable)

    size = zip_path.stat().st_size
    print(f"bundle    : {zip_path}")
    print(f"version   : {display}")
    print(f"files     : {len(payload)}")
    print(f"size      : {size / 1024:.0f} KiB")
    print(f"sha256    : {sha256(zip_path)}")
    for source, arcname, executable in manifest:
        mode = "0755" if executable else "0644"
        print(f"  {mode}  {arcname.removeprefix(bundle_name + '/')}  ({source.read_bytes().__len__()} bytes)")
    return zip_path


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Build the portable macOS runtime-loader zip.")
    parser.add_argument("--out", default=str(REPO_ROOT / "release"), help="output directory (default: release/)")
    parser.add_argument("--version", default=None, help="override the display version, e.g. 1.3.1.4")
    parser.add_argument("--check", action="store_true", help="verify that the packaged zip exists and is complete")
    args = parser.parse_args(argv)

    out_dir = Path(args.out).resolve()
    if args.check:
        display = args.version or read_display_version()
        zip_path = out_dir / f"ad-astra-runtime-loader-v{display}-beta-macos.zip"
        if not zip_path.exists():
            raise SystemExit(f"Missing bundle: {zip_path}")
        with zipfile.ZipFile(zip_path) as archive:
            names = archive.namelist()
        expected = {arcname for _, arcname, _ in build_manifest(f"ad-astra-runtime-loader-v{display}-beta")}
        expected |= {
            f"ad-astra-runtime-loader-v{display}-beta/VERSION",
            f"ad-astra-runtime-loader-v{display}-beta/SHA256SUMS",
        }
        missing = expected - set(names)
        if missing:
            raise SystemExit(f"Bundle is incomplete, missing: {sorted(missing)}")
        print(f"ok: {zip_path} contains {len(names)} entries")
        return 0

    build(out_dir, args.version)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
