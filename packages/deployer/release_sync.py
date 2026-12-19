#!/usr/bin/env python3
"""
AD ASTRA // Automatic Version Bumper, Builder, GitHub Sync & Release Publisher
-----------------------------------------------------------------------------
Automatically bumps semantic versions across the monorepo, docs, deployer, and
Studio plugin, builds/verifies assets, pushes cleanly to GitHub (`beta` or `main`),
and creates or updates the matching GitHub Pre-release (`vX.Y.Z.N-beta`) or Stable
Latest Release (`vX.Y.Z`).

Usage:
  python packages/deployer/release_sync.py --channel beta --build --push
  python packages/deployer/release_sync.py --channel stable --bump minor --build --push
  python packages/deployer/release_sync.py --no-bump --channel beta --push --no-release --message "chore(beta): sync"
  python packages/deployer/release_sync.py --channel beta --dry-run
"""

from __future__ import annotations

import argparse
import base64
import gzip
import hashlib
import importlib.util
import json
import os
import re
import subprocess
import sys
import time
import tempfile
from pathlib import Path

DEPLOYER_DIR = Path(__file__).resolve().parent
REPO_ROOT = DEPLOYER_DIR.parent.parent
RELEASE_DIR = REPO_ROOT / "release"
GITHUB_REPO = "Apollyonin/astra-theme-antigravity"

# Workspace publishing is allowlist based. Only these top-level entries are
# mirrored to GitHub; everything else (local handoff notes, private config,
# secrets, build output, media, archives and symlinks) stays local.
ALLOWED_ROOT_DIRS = {
    ".stitch",
    "ad-astra-design-kit",
    "ad-astra-shotcraft",
    "ad-astra-xhs",
    "docs",
    "legacy_reference",
    "packages",
    "scripts",
}

ALLOWED_ROOT_FILES = {
    ".gitignore",
    "AGENTS.md",
    "LICENSE",
    "README.en.md",
    "README.md",
    "agy-market.json",
    "package.json",
    "tsconfig.base.json",
    "REFACTOR_PROMPT.md",
}

DENY_DIR_NAMES = {
    "node_modules",
    "dist",
    "dist-playground",
    ".vite",
    "__pycache__",
    ".git",
    ".gemini-handoff",
    ".gemini",
    ".cache",
    ".turbo",
    ".opencode", ".ad-astra-signing", ".pnpm-store", ".venv", "venv", "tmp", "recordings",
    ".ssh", ".aws", ".gnupg", "secrets", "credentials",
    "ad-astra-pv",
    "trajectory-exports",
    "release",
    "coverage",
}

DENY_FILE_NAMES = {
    "package-lock.json",
    "Thumbs.db",
    ".DS_Store",
    ".npmrc",
    ".netrc",
    ".git-credentials",
    ".envrc",
    "credential.json",
    "credentials.json",
    "secret.json",
    "secrets.json",
}

DENY_SUFFIXES = (
    ".tsbuildinfo",
    ".log",
    ".pyc",
    ".mkv",
    ".mp4",
    ".mov",
    ".pem",
    ".key",
    ".p12",
    ".pfx",
    ".jks",
    ".keystore", ".asc", ".gpg", ".age", ".kdbx", ".pgpass", ".ovpn",
    ".bak", ".tmp", ".webm", ".pyo", ".trajectory.json",
    ".env", ".secret", ".secrets", ".token", ".credential", ".credentials",
)

ALLOWED_ROOT_DIRS_CASEFOLD = frozenset(name.casefold() for name in ALLOWED_ROOT_DIRS)
ALLOWED_ROOT_FILES_CASEFOLD = frozenset(name.casefold() for name in ALLOWED_ROOT_FILES)
DENY_DIR_NAMES_CASEFOLD = frozenset(name.casefold() for name in DENY_DIR_NAMES)
DENY_FILE_NAMES_CASEFOLD = frozenset(name.casefold() for name in DENY_FILE_NAMES)
DENY_SUFFIXES_CASEFOLD = tuple(suffix.casefold() for suffix in DENY_SUFFIXES)

SIGNING_KEY_ENV = "AD_ASTRA_SIGNING_KEY"
DEFAULT_SIGNING_KEY = Path.home() / ".ad-astra-signing" / "private.pem"
SIGNER_SCRIPT = REPO_ROOT / "scripts" / "sign-manifest.mjs"
PINNED_PUBLIC_KEY_SOURCE = REPO_ROOT / "packages" / "mcp-studio" / "server" / "release-public-key.ts"

RELEASE_CHECK_SCRIPTS = (
    "scripts/check-auto-inject.mjs",
    "scripts/check-interop.mjs",
    "scripts/check-macos-readonly.mjs",
    "scripts/check-phase-a.mjs",
    "scripts/check-phase-b.mjs",
    "scripts/check-update.mjs",
)

DISPLAY_VER_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?$")
PKG_VER_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)(?:(?:\.|-beta\.)(\d+))?$")
VER_PAT = r"\d+\.\d+\.\d+(?:\.\d+)?"
PKG_VER_PAT = r"\d+\.\d+\.\d+(?:(?:\.|-beta\.)\d+)?"


def normalize_display_version(raw: str) -> str:
    m = PKG_VER_RE.match(raw.strip())
    if not m:
        raise SystemExit(f"Invalid version format: {raw!r}")
    major, minor, patch = int(m.group(1)), int(m.group(2)), int(m.group(3))
    beta = int(m.group(4)) if m.group(4) is not None else 0
    return f"{major}.{minor}.{patch}.{beta}" if beta > 0 else f"{major}.{minor}.{patch}"


def to_npm_version(display_ver: str) -> str:
    m = DISPLAY_VER_RE.match(display_ver.strip())
    if not m:
        raise SystemExit(f"Invalid display version format: {display_ver!r}")
    major, minor, patch = int(m.group(1)), int(m.group(2)), int(m.group(3))
    beta = int(m.group(4)) if m.group(4) is not None else 0
    return f"{major}.{minor}.{patch}-beta.{beta}" if beta > 0 else f"{major}.{minor}.{patch}"


def read_current_version() -> str:
    pkg = json.loads((REPO_ROOT / "package.json").read_text(encoding="utf-8"))
    ver = str(pkg.get("version", "")).strip()
    if not PKG_VER_RE.match(ver):
        raise SystemExit(f"Invalid current root version in package.json: {ver!r}")
    return normalize_display_version(ver)


def compute_next_version(current: str, mode: str) -> str:
    m = DISPLAY_VER_RE.match(current.strip())
    if not m:
        raise SystemExit(f"Invalid version: {current!r}")
    major, minor, patch = int(m.group(1)), int(m.group(2)), int(m.group(3))
    beta_num = int(m.group(4)) if m.group(4) is not None else 0
    if mode == "beta":
        return f"{major}.{minor}.{patch}.{beta_num + 1}"
    if mode == "major":
        return f"{major + 1}.0.0"
    if mode == "minor":
        return f"{major}.{minor + 1}.0"
    return f"{major}.{minor}.{patch + 1}"


def build_version_rules(ver: str) -> list[tuple[str, list[tuple[str, str]]]]:
    npm_ver = to_npm_version(ver)
    return [
        (
            "package.json",
            [
                (rf'("version"\s*:\s*"){PKG_VER_PAT}(")', rf"\g<1>{npm_ver}\g<2>"),
                (rf'(Ad Astra // LONE TRAIL )v{VER_PAT}', rf"\g<1>v{ver}"),
            ],
        ),
        (
            "packages/design-tokens/package.json",
            [(rf'("version"\s*:\s*"){PKG_VER_PAT}(")', rf"\g<1>{npm_ver}\g<2>")],
        ),
        (
            "packages/host-overlay/package.json",
            [(rf'("version"\s*:\s*"){PKG_VER_PAT}(")', rf"\g<1>{npm_ver}\g<2>")],
        ),
        (
            "packages/playground/package.json",
            [(rf'("version"\s*:\s*"){PKG_VER_PAT}(")', rf"\g<1>{npm_ver}\g<2>")],
        ),
        (
            "packages/mcp-studio/package.json",
            [(rf'("version"\s*:\s*"){PKG_VER_PAT}(")', rf"\g<1>{npm_ver}\g<2>")],
        ),
        (
            "packages/host-overlay/src/main.ts",
            [(rf"(version\s*:\s*'){VER_PAT}(')", rf"\g<1>{ver}\g<2>")],
        ),
        (
            "packages/host-overlay/src/layout-shell/decorations.css",
            [
                (r"(CRT-01 // AD ASTRA · )\d+\.\d+(?:\.\d+){0,2}", rf"\g<1>{ver}"),
                (r"(GI-DB // DOSSIER · )\d+\.\d+(?:\.\d+){0,2}", rf"\g<1>{ver}"),
                (r"(ARC-01 // STASIS · )\d+\.\d+(?:\.\d+){0,2}", rf"\g<1>{ver}"),
            ],
        ),
        (
            "packages/mcp-studio/server/update-checker.ts",
            [(rf"(STUDIO_VERSION\s*=\s*'){VER_PAT}(')", rf"\g<1>{ver}\g<2>")],
        ),
        (
            "packages/mcp-studio/ui/hooks/useFlightControl.ts",
            [(rf"(STUDIO_UI_VERSION\s*=\s*'){VER_PAT}(')", rf"\g<1>{ver}\g<2>")],
        ),
        (
            "packages/playground/index.html",
            [(rf"(Ad Astra // LONE TRAIL )v{VER_PAT}", rf"\g<1>v{ver}")],
        ),
        (
            "packages/deployer/ad-astra-main.js",
            [
                (rf"(AD ASTRA OVERLAY )v{VER_PAT}", rf"\g<1>v{ver}"),
                (rf"(version:\s*'){VER_PAT}(')", rf"\g<1>{ver}\g<2>"),
            ],
        ),
        (
            "packages/deployer/patch_asar.py",
            [
                # Strictly preserve MARK_V3, V3_SNIPPET, V3_SNIPPET_RE, PATCHER_VERSION!
                (rf"(AD ASTRA )v{VER_PAT}( // Lossless)", rf"\g<1>v{ver}\g<2>"),
                (rf"(\[ensure\] Ad Astra )v{VER_PAT}", rf"\g<1>v{ver}"),
                (rf"(\[OK\] Ad Astra )v{VER_PAT}( deployed)", rf"\g<1>v{ver}\g<2>"),
                (rf'(description="Ad Astra )v{VER_PAT}( Lossless)', rf"\g<1>v{ver}\g<2>"),
                (rf'(help="Inject Ad Astra )v{VER_PAT}( into app\.asar")', rf"\g<1>v{ver}\g<2>"),
            ],
        ),
        (
            "packages/deployer/sync_plugin.py",
            [
                (rf'("version"\s*:\s*"){VER_PAT}(")', rf"\g<1>{ver}\g<2>"),
                (rf"(Ad Astra // LONE TRAIL )v{VER_PAT}", rf"\g<1>v{ver}"),
            ],
        ),
        (
            "README.md",
            [(rf"(# Ad Astra // LONE TRAIL \(孤星\) )v{VER_PAT}", rf"\g<1>v{ver}")],
        ),
        (
            "README.en.md",
            [(rf"(# Ad Astra // LONE TRAIL )v{VER_PAT}", rf"\g<1>v{ver}")],
        ),
        (
            "docs/ACCEPTANCE_CHECKLIST.md",
            [(rf"(# Ad Astra // LONE TRAIL )v{VER_PAT}", rf"\g<1>v{ver}")],
        ),
        (
            "docs/DESIGN_SYSTEM.md",
            [(rf"(# Ad Astra // LONE TRAIL Design System Spec \()v{VER_PAT}(\))", rf"\g<1>v{ver}\g<2>")],
        ),
        (
            "ad-astra-xhs/cards.html",
            [
                (rf"(Ad Astra // LONE TRAIL )v{VER_PAT}", rf"\g<1>v{ver}"),
                (rf"(AD ASTRA // LONE TRAIL )v{VER_PAT}", rf"\g<1>v{ver}"),
                (rf"(AD ASTRA STUDIO )v{VER_PAT}", rf"\g<1>v{ver}"),
            ],
        ),
        (
            "ad-astra-xhs/copy.md",
            [(rf"(# Ad Astra // LONE TRAIL )v{VER_PAT}", rf"\g<1>v{ver}")],
        ),
    ]


def apply_version(target_ver: str, dry_run: bool = False) -> list[str]:
    changed: list[str] = []
    for rel_path, patterns in build_version_rules(target_ver):
        fp = REPO_ROOT / rel_path
        if not fp.exists():
            continue
        orig = fp.read_bytes().decode("utf-8")
        updated = orig
        for pat, repl in patterns:
            updated = re.sub(pat, repl, updated)
        if updated != orig:
            changed.append(rel_path)
            if not dry_run:
                fp.write_bytes(updated.encode("utf-8"))
    return changed


def run_step(cmd: list[str]) -> None:
    print(f"[run] {' '.join(cmd)}")
    use_shell = os.name == "nt" and cmd[0] in ("npm", "npx")
    res = subprocess.run(cmd, cwd=str(REPO_ROOT), shell=use_shell)
    if res.returncode != 0:
        raise SystemExit(f"Command failed ({res.returncode}): {' '.join(cmd)}")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def load_sync_plugin_module():
    spec = importlib.util.spec_from_file_location("_ad_astra_sync_plugin", DEPLOYER_DIR / "sync_plugin.py")
    if spec is None or spec.loader is None:
        raise SystemExit("Failed to load packages/deployer/sync_plugin.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def write_release_asset(path: Path, data: bytes) -> None:
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        staged = Path(tmp.name)
    try:
        staged.write_bytes(data)
        os.replace(staged, path)
    finally:
        staged.unlink(missing_ok=True)


def signing_key_path() -> Path:
    override = os.environ.get(SIGNING_KEY_ENV, "").strip()
    return Path(override).expanduser() if override else DEFAULT_SIGNING_KEY


def read_pinned_release_public_key() -> str:
    try:
        source = PINNED_PUBLIC_KEY_SOURCE.read_text(encoding="utf-8")
    except OSError as exc:
        raise SystemExit(f"Cannot read pinned release public key source: {exc}") from exc
    match = re.search(r"RELEASE_PUBLIC_KEY_SPKI_BASE64\s*=\s*'([A-Za-z0-9+/=]+)'", source)
    if not match:
        raise SystemExit("Pinned release public key is missing from packages/mcp-studio/server/release-public-key.ts")
    return match.group(1)


def run_manifest_signer(args: list[str]) -> str:
    if not SIGNER_SCRIPT.is_file():
        raise SystemExit(f"Release manifest signer script is missing: {SIGNER_SCRIPT}")
    res = subprocess.run(
        ["node", str(SIGNER_SCRIPT), *args],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        detail = (res.stderr or res.stdout).strip()
        raise SystemExit(f"Ed25519 release manifest signing failed: {detail}")
    return (res.stdout or res.stderr).strip()


def ensure_publish_signing_ready() -> None:
    """Fail before any GitHub write when the pinned Ed25519 key is unavailable."""
    key_path = signing_key_path()
    if not key_path.is_file():
        raise SystemExit(
            f"Ed25519 signing key not found at {key_path}; refusing to push a release. "
            "Create ~/.ad-astra-signing/private.pem with the key matching the pinned public key."
        )
    output = run_manifest_signer(
        ["--check-key", "--key", str(key_path), "--expect-spki", read_pinned_release_public_key()]
    )
    print(output)


def verify_release_manifest(manifest_path: Path) -> None:
    if not manifest_path.is_file():
        raise SystemExit(f"Release manifest is missing: {manifest_path}")
    output = run_manifest_signer(
        ["--manifest", str(manifest_path), "--verify", "--public-spki", read_pinned_release_public_key()]
    )
    print(output)


def sign_release_manifest(manifest_path: Path, required: bool = True) -> bool:
    """Sign the final manifest in place after every field (including studio) is set."""
    if not manifest_path.is_file():
        raise SystemExit(f"Release manifest is missing: {manifest_path}")
    key_path = signing_key_path()
    if not key_path.is_file():
        message = (
            f"Ed25519 signing key not found at {key_path}; the release manifest is unsigned. "
            "Create ~/.ad-astra-signing/private.pem before publishing."
        )
        if required:
            raise SystemExit(message)
        print(f"[sign] WARNING: {message}")
        return False
    output = run_manifest_signer(
        [
            "--manifest",
            str(manifest_path),
            "--key",
            str(key_path),
            "--expect-spki",
            read_pinned_release_public_key(),
        ]
    )
    print(output)
    verify_release_manifest(manifest_path)
    return True


def build_runtime_release_assets(
    version: str,
    mandatory: bool = False,
    min_supported_version: str | None = None,
    mandatory_reason: str | None = None,
) -> tuple[Path, Path]:
    sync_mod = load_sync_plugin_module()
    plugin_json = {**sync_mod.PLUGIN_JSON, "version": version}

    overlay_sources: dict[str, Path] = {
        "ad-astra-main.js": REPO_ROOT / "packages" / "deployer" / "ad-astra-main.js",
        "overlay.js": REPO_ROOT / "packages" / "host-overlay" / "dist" / "overlay.js",
        "overlay.css": REPO_ROOT / "packages" / "host-overlay" / "dist" / "overlay.css",
    }
    for rel, src in overlay_sources.items():
        if not src.exists():
            raise SystemExit(f"Missing built overlay asset for release bundle: {src}")

    server_mjs = REPO_ROOT / "packages" / "mcp-studio" / "dist" / "server.mjs"
    studio_html = REPO_ROOT / "packages" / "mcp-studio" / "dist" / "studio.html"
    for src in (server_mjs, studio_html):
        if not src.exists():
            raise SystemExit(f"Missing built studio asset for release bundle: {src}")

    plugin_raw_map: dict[str, bytes] = {
        "plugin.json": (json.dumps(plugin_json, indent=2, ensure_ascii=False) + "\n").encode("utf-8"),
        "mcp_config.json": (json.dumps(sync_mod.MCP_CONFIG_JSON, indent=2, ensure_ascii=False) + "\n").encode("utf-8"),
        "README.md": str(sync_mod.PLUGIN_README).encode("utf-8"),
        "assets/logo.svg": str(sync_mod.LOGO_SVG).encode("utf-8"),
        "skills/ad-astra/SKILL.md": str(sync_mod.SKILL_MD).encode("utf-8"),
        "dist/server.mjs": server_mjs.read_bytes(),
        "dist/studio.html": studio_html.read_bytes(),
    }

    generated_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    overlay_entries: dict[str, dict[str, object]] = {}
    plugin_entries: dict[str, dict[str, object]] = {}
    manifest_files: dict[str, str] = {}

    for rel, src in overlay_sources.items():
        raw = src.read_bytes()
        digest = sha256_bytes(raw)
        overlay_entries[rel] = {
            "sha256": digest,
            "size": len(raw),
            "base64": base64.b64encode(raw).decode("ascii"),
        }
        manifest_files[f"overlay/{rel}"] = digest

    for rel, raw in plugin_raw_map.items():
        digest = sha256_bytes(raw)
        plugin_entries[rel] = {
            "sha256": digest,
            "size": len(raw),
            "base64": base64.b64encode(raw).decode("ascii"),
        }
        manifest_files[f"plugin/{rel}"] = digest

    bundle_payload = {
        "schemaVersion": 1,
        "version": version,
        "generatedAt": generated_at,
        "files": {
            "overlay": overlay_entries,
            "plugin": plugin_entries,
        },
    }
    bundle_json = json.dumps(bundle_payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    bundle_bytes = gzip.compress(bundle_json, compresslevel=9)

    RELEASE_DIR.mkdir(parents=True, exist_ok=True)
    bundle_path = RELEASE_DIR / f"ad-astra-runtime-v{version}.json.gz"
    manifest_path = RELEASE_DIR / "ad-astra-manifest.json"
    bundle_sha = sha256_bytes(bundle_bytes)

    write_release_asset(bundle_path, bundle_bytes)
    manifest_payload: dict[str, object] = {
        "schemaVersion": 1,
        "version": version,
        "generatedAt": generated_at,
        "bundleName": bundle_path.name,
        "bundleSha256": bundle_sha,
        "bundleSize": len(bundle_bytes),
        "mandatory": bool(mandatory),
        "files": manifest_files,
    }
    if mandatory or min_supported_version:
        manifest_payload["minSupportedVersion"] = (min_supported_version or version).strip()
    if mandatory or mandatory_reason:
        manifest_payload["mandatoryReason"] = (
            mandatory_reason
            or f"v{version} 为强制更新版本，包含关键界面与兼容性修复，请立即升级。"
        )
    write_release_asset(manifest_path, (json.dumps(manifest_payload, indent=2, ensure_ascii=False) + "\n").encode("utf-8"))
    print(f"[release-bundle] built {bundle_path.name} ({len(bundle_bytes)} bytes, sha256={bundle_sha[:12]}) + ad-astra-manifest.json")
    return bundle_path, manifest_path


def build_market_release_tarball() -> Path:
    agy_market_path = REPO_ROOT / "agy-market.json"
    asset_name = "ad-astra-studio.tar.gz"
    if agy_market_path.exists():
        agy_meta = json.loads(agy_market_path.read_text(encoding="utf-8"))
        configured = str(agy_meta.get("releaseAsset", "")).strip()
        if configured:
            if Path(configured).name != configured or not configured.endswith(".tar.gz"):
                raise SystemExit(f"Invalid agy-market.json releaseAsset (expected plain .tar.gz filename): {configured!r}")
            asset_name = configured

    run_step(["npm", "run", "pack:release"])
    tarball_path = RELEASE_DIR / asset_name
    if not tarball_path.exists():
        raise SystemExit(f"Expected AGY Market release tarball not found: {tarball_path}")
    tarball_bytes = tarball_path.read_bytes()
    tarball_sha = sha256_bytes(tarball_bytes)
    manifest_path = RELEASE_DIR / "ad-astra-manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest.update(studioName=asset_name, studioSha256=tarball_sha, studioSize=len(tarball_bytes))
    write_release_asset(manifest_path, (json.dumps(manifest, indent=2, ensure_ascii=False) + "\n").encode("utf-8"))
    print(f"[release-tarball] built {tarball_path.name} ({len(tarball_bytes)} bytes, sha256={tarball_sha[:12]})")
    return tarball_path


def run_release_checks() -> None:
    """Force the interop/phase/auto-inject/update checks before any sync step."""
    run_step([sys.executable, "-B", "packages/deployer/test_release_sync.py"])
    run_step([sys.executable, "-B", "packages/deployer/test_macos_readonly.py"])
    for rel_path in RELEASE_CHECK_SCRIPTS:
        script = REPO_ROOT / rel_path
        if not script.is_file():
            raise SystemExit(f"Required release check script is missing: {rel_path}")
        run_step(["node", rel_path])


def prepare_release_assets(
    version: str,
    mandatory: bool = False,
    min_supported_version: str | None = None,
    mandatory_reason: str | None = None,
    require_signature: bool = True,
) -> tuple[Path, Path, Path]:
    """Build the final bundle/tarball, merge studio fields, then sign the manifest."""
    bundle_path, manifest_path = build_runtime_release_assets(
        version,
        mandatory=mandatory,
        min_supported_version=min_supported_version,
        mandatory_reason=mandatory_reason,
    )
    tarball_path = build_market_release_tarball()
    sign_release_manifest(manifest_path, required=require_signature)
    return bundle_path, manifest_path, tarball_path


def run_build_and_sync(
    version: str,
    mandatory: bool = False,
    min_supported_version: str | None = None,
    mandatory_reason: str | None = None,
    require_signature: bool = False,
) -> tuple[Path, Path, Path]:
    run_step(["npm", "run", "typecheck"])
    run_step(["npm", "run", "build"])
    run_step(["node", "--check", "packages/deployer/ad-astra-main.js"])
    run_step(["node", "--check", "packages/host-overlay/dist/overlay.js"])
    run_step(["node", "--check", "packages/mcp-studio/dist/server.mjs"])
    run_release_checks()
    run_step([sys.executable, "packages/deployer/patch_asar.py", "--sync-assets"])
    run_step([sys.executable, "packages/deployer/patch_asar.py", "--dry-run"])
    run_step([sys.executable, "packages/deployer/sync_plugin.py", "--sync"])
    run_step([sys.executable, "packages/deployer/sync_plugin.py", "--check"])
    return prepare_release_assets(
        version,
        mandatory=mandatory,
        min_supported_version=min_supported_version,
        mandatory_reason=mandatory_reason,
        require_signature=require_signature,
    )


def gh_api(endpoint: str, method: str = "GET", payload: dict | None = None, retries: int = 3) -> dict:
    cmd = ["gh", "api", endpoint, "-X", method]
    stdin_data = None
    if payload is not None:
        cmd.extend(["--input", "-"])
        stdin_data = json.dumps(payload, ensure_ascii=False).encode("utf-8")

    last_err = ""
    for attempt in range(1, retries + 1):
        res = subprocess.run(cmd, input=stdin_data, capture_output=True)
        if res.returncode == 0:
            out = res.stdout.decode("utf-8", errors="replace").strip()
            return json.loads(out) if out else {}
        last_err = res.stderr.decode("utf-8", errors="replace").strip()
        if attempt < retries:
            time.sleep(attempt)
    raise SystemExit(f"gh api {method} {endpoint} failed: {last_err}")


def is_secret_filename(name: str) -> bool:
    lowered = name.casefold()
    if lowered == ".env" or lowered.startswith((".env.", ".npmrc.")):
        return True
    if lowered in {"id_rsa", "id_dsa", "id_ecdsa", "id_ed25519"}:
        return True
    return lowered.startswith(("id_rsa.", "id_ed25519.", "id_ecdsa."))


def should_publish_path(rel_path: Path) -> bool:
    """Return True only for explicit source/doc files safe to mirror to GitHub."""
    if rel_path.is_absolute():
        return False
    parts = rel_path.parts
    if not parts or any(part in ("", ".", "..") for part in parts):
        return False
    # Compare case-insensitively so Windows-style casing and nested variants
    # such as .GEMINI-HANDOFF / PRIVATE.PEM / Credentials.JSON cannot slip through.
    lowered = [part.casefold() for part in parts]
    if len(parts) == 1:
        if lowered[0] not in ALLOWED_ROOT_FILES_CASEFOLD:
            return False
    elif lowered[0] not in ALLOWED_ROOT_DIRS_CASEFOLD:
        return False
    for part in lowered[:-1]:
        if part in DENY_DIR_NAMES_CASEFOLD:
            return False
    name = lowered[-1]
    if name in DENY_FILE_NAMES_CASEFOLD:
        return False
    if any(name.endswith(sfx) for sfx in DENY_SUFFIXES_CASEFOLD):
        return False
    return not is_secret_filename(name)


def should_publish_dir(rel_path: Path) -> bool:
    parts = [part.casefold() for part in rel_path.parts]
    if not parts:
        return False
    if len(parts) == 1:
        return parts[0] in ALLOWED_ROOT_DIRS_CASEFOLD
    if parts[0] not in ALLOWED_ROOT_DIRS_CASEFOLD:
        return False
    return not any(part in DENY_DIR_NAMES_CASEFOLD for part in parts)


def is_symlink_or_junction(path: Path) -> bool:
    try:
        if path.is_symlink():
            return True
        is_junction = getattr(path, "is_junction", None)
        return bool(is_junction and is_junction())
    except OSError:
        return True


def git_blob_sha(data: bytes) -> str:
    header = f"blob {len(data)}\0".encode("utf-8")
    return hashlib.sha1(header + data).hexdigest()


def collect_workspace_files(root: Path = REPO_ROOT) -> list[tuple[str, bytes, str]]:
    """Collect allowlisted regular files below ``root`` without following links."""
    root = root.resolve()
    # Honor nested .gitignore files and local exclusions in a Git checkout.
    # This is a read-only index query; failures fall back to the allowlist walk.
    visible = None
    if (root / ".git").exists():
        try:
            listing = subprocess.check_output(
                ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"],
                cwd=root,
                stderr=subprocess.DEVNULL,
            )
            visible = {entry for entry in listing.decode("utf-8").split("\0") if entry}
        except (OSError, subprocess.CalledProcessError) as exc:
            raise SystemExit("Unable to check Git exclusions") from exc
        if not visible:
            raise SystemExit("Refusing to publish an empty Git listing")
    elif root == REPO_ROOT.resolve():
        raise SystemExit("Publishing requires a Git checkout to enforce ignore rules")
    items: list[tuple[str, bytes, str]] = []
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        current = Path(dirpath)
        kept_dirs: list[str] = []
        for dirname in sorted(dirnames):
            full = current / dirname
            rel = full.relative_to(root)
            if not should_publish_dir(rel) or is_symlink_or_junction(full):
                continue
            kept_dirs.append(dirname)
        dirnames[:] = kept_dirs
        for fname in sorted(filenames):
            full = current / fname
            rel = full.relative_to(root)
            if visible is not None and rel.as_posix() not in visible:
                continue
            if not should_publish_path(rel) or is_symlink_or_junction(full):
                continue
            try:
                if not full.is_file():
                    continue
                full.resolve().relative_to(root)
            except (OSError, ValueError):
                continue
            data = full.read_bytes()
            items.append((rel.as_posix(), data, git_blob_sha(data)))
    items.sort(key=lambda item: item[0])
    return items


def build_tree_payload(parent_tree_sha: str, tree_entries: list[dict[str, str]]) -> dict[str, object]:
    """Overlay local blobs on the current remote tree so remote-only files survive."""
    return {"base_tree": parent_tree_sha, "tree": tree_entries}


def upload_release_assets(tag: str, asset_paths: list[Path], retries: int = 3) -> None:
    cmd = [
        "gh",
        "release",
        "upload",
        tag,
        *[str(p) for p in asset_paths],
        "--repo",
        GITHUB_REPO,
        "--clobber",
    ]
    last_err = ""
    for attempt in range(1, retries + 1):
        res = subprocess.run(cmd, capture_output=True)
        if res.returncode == 0:
            names = ", ".join(p.name for p in asset_paths)
            print(f"[release] uploaded assets: {names}")
            return
        last_err = res.stderr.decode("utf-8", errors="replace").strip() or res.stdout.decode("utf-8", errors="replace").strip()
        if attempt < retries:
            time.sleep(attempt * 1.5)
    raise SystemExit(f"gh release upload {tag} failed: {last_err}")


def ensure_branch_ref(target_branch: str) -> str:
    check_ref = subprocess.run(
        ["gh", "api", f"repos/{GITHUB_REPO}/git/ref/heads/{target_branch}"],
        capture_output=True,
    )
    if check_ref.returncode == 0:
        ref_info = json.loads(check_ref.stdout.decode("utf-8", errors="replace"))
        return str(ref_info["object"]["sha"])

    main_info = gh_api(f"repos/{GITHUB_REPO}/git/ref/heads/main")
    main_sha = str(main_info["object"]["sha"])
    gh_api(
        f"repos/{GITHUB_REPO}/git/refs",
        method="POST",
        payload={"ref": f"refs/heads/{target_branch}", "sha": main_sha},
    )
    print(f"[sync] created branch {target_branch} from main ({main_sha[:7]})")
    return main_sha


def sync_branch_to_sha(branch_name: str, target_sha: str) -> None:
    check_ref = subprocess.run(
        ["gh", "api", f"repos/{GITHUB_REPO}/git/ref/heads/{branch_name}"],
        capture_output=True,
    )
    if check_ref.returncode == 0:
        gh_api(
            f"repos/{GITHUB_REPO}/git/refs/heads/{branch_name}",
            method="PATCH",
            payload={"sha": target_sha, "force": True},
        )
    else:
        gh_api(
            f"repos/{GITHUB_REPO}/git/refs",
            method="POST",
            payload={"ref": f"refs/heads/{branch_name}", "sha": target_sha},
        )
    print(f"[sync] synced {branch_name} -> {target_sha[:7]}")


def push_and_release(
    version: str,
    commit_msg: str,
    release_notes: str | None,
    channel: str = "beta",
    branch: str | None = None,
    publish_release: bool = True,
    mandatory: bool = False,
    min_supported_version: str | None = None,
    mandatory_reason: str | None = None,
    assets: tuple[Path, Path, Path] | None = None,
) -> tuple[str, str]:
    bundle_path: Path | None = None
    manifest_path: Path | None = None
    tarball_path: Path | None = None
    if publish_release:
        # Sign and verify before any GitHub mutation so an unavailable or
        # mismatched key aborts the push instead of publishing an unsigned asset.
        ensure_publish_signing_ready()
        if assets is None:
            raise SystemExit("Publishing requires assets from a validated --build")
        bundle_path, manifest_path, tarball_path = assets
        verify_release_manifest(manifest_path)

    target_branch = branch or ("beta" if channel == "beta" else "main")
    parent_sha = ensure_branch_ref(target_branch)
    parent_commit = gh_api(f"repos/{GITHUB_REPO}/git/commits/{parent_sha}")
    parent_tree_sha = parent_commit["tree"]["sha"]
    base_tree = gh_api(f"repos/{GITHUB_REPO}/git/trees/{parent_tree_sha}?recursive=1")
    existing_blobs = {
        entry["path"]: entry["sha"]
        for entry in base_tree.get("tree", [])
        if entry.get("type") == "blob"
    }

    files = collect_workspace_files()
    tree_entries: list[dict[str, str]] = []
    uploaded = 0
    reused = 0

    for rel_posix, data, local_sha in files:
        if existing_blobs.get(rel_posix) == local_sha:
            blob_sha = local_sha
            reused += 1
        else:
            res = gh_api(
                f"repos/{GITHUB_REPO}/git/blobs",
                method="POST",
                payload={
                    "content": base64.b64encode(data).decode("ascii"),
                    "encoding": "base64",
                },
            )
            blob_sha = res["sha"]
            uploaded += 1
        tree_entries.append(
            {"path": rel_posix, "mode": "100644", "type": "blob", "sha": blob_sha}
        )

    print(f"[sync] files={len(files)}, reused={reused}, uploaded={uploaded}")
    # base_tree preserves remote-only files; allowlisted local files are overlaid.
    tree = gh_api(
        f"repos/{GITHUB_REPO}/git/trees",
        method="POST",
        payload=build_tree_payload(parent_tree_sha, tree_entries),
    )
    commit = gh_api(
        f"repos/{GITHUB_REPO}/git/commits",
        method="POST",
        payload={
            "message": commit_msg,
            "tree": tree["sha"],
            "parents": [parent_sha],
        },
    )
    new_sha = commit["sha"]
    gh_api(
        f"repos/{GITHUB_REPO}/git/refs/heads/{target_branch}",
        method="PATCH",
        payload={"sha": new_sha, "force": False},
    )
    print(f"[sync] updated {target_branch} -> {new_sha}")

    if channel == "stable" and target_branch == "main":
        sync_branch_to_sha("beta", new_sha)

    if not publish_release:
        print("[sync] branch-only push complete (no GitHub Release created)")
        return new_sha, ""

    if channel == "beta":
        tag = f"v{version}-beta"
        release_name = f"Ad Astra // LONE TRAIL Beta {version}"
        is_prerelease = True
        make_latest = "false"
        default_body = (
            f"## Ad Astra // LONE TRAIL Beta {version} (Pre-release)\n\n"
            f"- Branch: `{target_branch}`\n"
            f"- {commit_msg}\n"
        )
    else:
        tag = f"v{version}"
        release_name = f"Ad Astra // LONE TRAIL {tag}"
        is_prerelease = False
        make_latest = "true"
        default_body = f"## Ad Astra // LONE TRAIL {tag}\n\n- {commit_msg}\n"

    body_text = release_notes or default_body
    if mandatory:
        resolved_reason = (
            mandatory_reason
            or f"v{version} 为强制更新版本，包含关键界面与兼容性修复，请立即升级。"
        )
        if "[MANDATORY_UPDATE]" not in body_text:
            body_text = (
                f"> **[MANDATORY_UPDATE]** 强制更新（最低兼容基线：v{(min_supported_version or version).strip()}）\n"
                f"> 强制更新说明: {resolved_reason}\n\n"
                + body_text
            )

    check_rel = subprocess.run(
        ["gh", "api", f"repos/{GITHUB_REPO}/releases/tags/{tag}"],
        capture_output=True,
    )
    if check_rel.returncode == 0:
        rel_obj = json.loads(check_rel.stdout.decode("utf-8", errors="replace"))
        gh_api(
            f"repos/{GITHUB_REPO}/git/refs/tags/{tag}",
            method="PATCH",
            payload={"sha": new_sha, "force": True},
        )
        rel_out = gh_api(
            f"repos/{GITHUB_REPO}/releases/{rel_obj['id']}",
            method="PATCH",
            payload={
                "tag_name": tag,
                "target_commitish": target_branch,
                "name": release_name,
                "body": body_text,
                "draft": False,
                "prerelease": is_prerelease,
                "make_latest": make_latest,
            },
        )
    else:
        rel_out = gh_api(
            f"repos/{GITHUB_REPO}/releases",
            method="POST",
            payload={
                "tag_name": tag,
                "target_commitish": new_sha,
                "name": release_name,
                "body": body_text,
                "draft": False,
                "prerelease": is_prerelease,
                "make_latest": make_latest,
            },
        )

    release_url = str(rel_out.get("html_url", f"https://github.com/{GITHUB_REPO}/releases/tag/{tag}"))
    print(f"[release] published {tag} ({channel}, prerelease={is_prerelease}) -> {release_url}")
    if bundle_path is None or manifest_path is None or tarball_path is None:
        raise SystemExit("Release assets were not prepared before publishing")
    verify_release_manifest(manifest_path)
    upload_release_assets(tag, [bundle_path, manifest_path, tarball_path])
    return new_sha, release_url


def main() -> int:
    ap = argparse.ArgumentParser(description="Ad Astra automated version bump & GitHub release tool")
    ap.add_argument(
        "--channel",
        choices=["beta", "stable"],
        default="beta",
        help="Release channel: beta (default, pushes `beta` branch as pre-release) or stable (`main` branch Latest release)",
    )
    ap.add_argument("--branch", help="Optional explicit branch override (default: beta for beta channel, main for stable)")
    ap.add_argument("--bump", choices=["beta", "patch", "minor", "major"], default=None, help="Version bump level (defaults: beta for beta, minor for stable)")
    ap.add_argument("--version", help="Explicit target version X.Y.Z or X.Y.Z.N")
    ap.add_argument("--no-bump", action="store_true", help="Keep current version")
    ap.add_argument("--build", action="store_true", help="Run typecheck, build, ASAR & plugin sync checks")
    ap.add_argument("--push", action="store_true", help="Push target branch and create/update GitHub Release")
    ap.add_argument("--no-release", action="store_true", help="Skip creating/updating a GitHub Release when --push is set")
    ap.add_argument("--message", help="Commit message when pushing")
    ap.add_argument("--notes", help="Optional release notes body")
    ap.add_argument("--mandatory", action="store_true", help="Mark release as mandatory update in manifest and release notes")
    ap.add_argument("--min-supported-version", help="Minimum supported version (X.Y.Z or X.Y.Z.N); defaults to target version when --mandatory is set")
    ap.add_argument("--mandatory-reason", help="Optional mandatory update reason written to manifest & release notes")
    ap.add_argument("--dry-run", action="store_true", help="Preview version changes without writing or pushing")
    args = ap.parse_args()

    if args.min_supported_version and not DISPLAY_VER_RE.match(args.min_supported_version.strip()):
        raise SystemExit(
            f"Invalid --min-supported-version format (expected X.Y.Z or X.Y.Z.N): {args.min_supported_version!r}"
        )

    target_branch = args.branch or ("beta" if args.channel == "beta" else "main")
    current_ver = read_current_version()
    if args.no_bump:
        target_ver = current_ver
    elif args.version:
        if not DISPLAY_VER_RE.match(args.version.strip()):
            raise SystemExit(f"Invalid --version format (expected X.Y.Z or X.Y.Z.N): {args.version!r}")
        target_ver = normalize_display_version(args.version)
    else:
        bump_mode = args.bump or ("beta" if args.channel == "beta" else "minor")
        target_ver = compute_next_version(current_ver, bump_mode)

    target_match = DISPLAY_VER_RE.match(target_ver)
    if args.channel == "stable" and target_match and target_match.group(4) is not None:
        raise SystemExit(f"Stable channel releases must use 3-segment X.Y.Z versions, got {target_ver!r}")

    npm_ver = to_npm_version(target_ver)
    npm_info = f" (npm={npm_ver})" if npm_ver != target_ver else ""
    preview_tag = f"v{target_ver}-beta" if args.channel == "beta" else f"v{target_ver}"
    print(
        f"[version] channel={args.channel} branch={target_branch} "
        f"current={current_ver} -> target={target_ver}{npm_info} tag={preview_tag}"
    )
    publish_release = args.push and not args.no_release
    if publish_release and not args.build and not args.dry_run:
        raise SystemExit("Publishing requires --build with --push")
    if publish_release and not args.dry_run:
        # Refuse to touch versions or start a long release build when the pinned
        # signing key is absent.
        ensure_publish_signing_ready()
    changed = apply_version(target_ver, dry_run=args.dry_run)
    for rel in changed:
        print(f"  [{'dry-run' if args.dry_run else 'updated'}] {rel}")

    if args.dry_run:
        return 0

    assets: tuple[Path, Path, Path] | None = None
    if args.build:
        assets = run_build_and_sync(
            target_ver,
            mandatory=args.mandatory,
            min_supported_version=args.min_supported_version,
            mandatory_reason=args.mandatory_reason,
            require_signature=publish_release,
        )

    if args.push:
        default_msg = (
            f"beta(v{target_ver}-beta): publish Beta {target_ver} build"
            if args.channel == "beta"
            else f"release(v{target_ver}): bump version to v{target_ver} and publish official build"
        )
        msg = args.message or default_msg
        push_and_release(
            target_ver,
            msg,
            args.notes,
            channel=args.channel,
            branch=target_branch,
            publish_release=not args.no_release,
            mandatory=args.mandatory,
            min_supported_version=args.min_supported_version,
            mandatory_reason=args.mandatory_reason,
            assets=assets,
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
