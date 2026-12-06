#!/usr/bin/env python3
"""
AD ASTRA // Automatic Version Bumper, Builder, GitHub Sync & Release Publisher
-----------------------------------------------------------------------------
Automatically bumps semantic versions across the monorepo, docs, deployer, and
Studio plugin, builds/verifies assets, pushes cleanly to GitHub `main`, and
creates or updates the matching GitHub Release `vX.Y.Z`.

Usage:
  python packages/deployer/release_sync.py --bump patch --build --push
  python packages/deployer/release_sync.py --version 4.3.0 --build
  python packages/deployer/release_sync.py --no-bump --push --message "chore: publish release"
  python packages/deployer/release_sync.py --dry-run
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
from pathlib import Path

DEPLOYER_DIR = Path(__file__).resolve().parent
REPO_ROOT = DEPLOYER_DIR.parent.parent
RELEASE_DIR = REPO_ROOT / "release"
GITHUB_REPO = "Apollyonin/astra-theme-antigravity"

EXCLUDE_DIRS = {
    "node_modules",
    "dist",
    "dist-playground",
    ".vite",
    "__pycache__",
    ".git",
    "ad-astra-pv",
    "trajectory-exports",
    "release",
}

EXCLUDE_FILES = {
    "package-lock.json",
    "Thumbs.db",
    ".DS_Store",
}

EXCLUDE_SUFFIXES = (".tsbuildinfo", ".log", ".pyc", ".mkv", ".mp4")

SEMVER_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)$")


def read_current_version() -> str:
    pkg = json.loads((REPO_ROOT / "package.json").read_text(encoding="utf-8"))
    ver = str(pkg.get("version", "")).strip()
    if not SEMVER_RE.match(ver):
        raise SystemExit(f"Invalid current root version in package.json: {ver!r}")
    return ver


def compute_next_version(current: str, mode: str) -> str:
    m = SEMVER_RE.match(current)
    if not m:
        raise SystemExit(f"Invalid semver: {current!r}")
    major, minor, patch = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if mode == "major":
        return f"{major + 1}.0.0"
    if mode == "minor":
        return f"{major}.{minor + 1}.0"
    return f"{major}.{minor}.{patch + 1}"


def build_version_rules(ver: str) -> list[tuple[str, list[tuple[str, str]]]]:
    return [
        (
            "package.json",
            [
                (r'("version"\s*:\s*")\d+\.\d+\.\d+(")', rf"\g<1>{ver}\g<2>"),
                (r'(Ad Astra // LONE TRAIL )v\d+\.\d+\.\d+', rf"\g<1>v{ver}"),
            ],
        ),
        (
            "packages/design-tokens/package.json",
            [(r'("version"\s*:\s*")\d+\.\d+\.\d+(")', rf"\g<1>{ver}\g<2>")],
        ),
        (
            "packages/host-overlay/package.json",
            [(r'("version"\s*:\s*")\d+\.\d+\.\d+(")', rf"\g<1>{ver}\g<2>")],
        ),
        (
            "packages/playground/package.json",
            [(r'("version"\s*:\s*")\d+\.\d+\.\d+(")', rf"\g<1>{ver}\g<2>")],
        ),
        (
            "packages/mcp-studio/package.json",
            [(r'("version"\s*:\s*")\d+\.\d+\.\d+(")', rf"\g<1>{ver}\g<2>")],
        ),
        (
            "packages/host-overlay/src/main.ts",
            [(r"(version\s*:\s*')\d+\.\d+\.\d+(')", rf"\g<1>{ver}\g<2>")],
        ),
        (
            "packages/host-overlay/src/layout-shell/decorations.css",
            [
                (r"(CRT-01 // AD ASTRA · )\d+\.\d+(?:\.\d+)?", rf"\g<1>{ver}"),
                (r"(GI-DB // DOSSIER · )\d+\.\d+(?:\.\d+)?", rf"\g<1>{ver}"),
                (r"(ARC-01 // STASIS · )\d+\.\d+(?:\.\d+)?", rf"\g<1>{ver}"),
            ],
        ),
        (
            "packages/mcp-studio/server/update-checker.ts",
            [(r"(STUDIO_VERSION\s*=\s*')\d+\.\d+\.\d+(')", rf"\g<1>{ver}\g<2>")],
        ),
        (
            "packages/mcp-studio/ui/hooks/useFlightControl.ts",
            [
                (r"(studioVersion\s*:\s*')\d+\.\d+\.\d+(')", rf"\g<1>{ver}\g<2>"),
                (r"(name:\s*'Ad Astra Studio',\s*version:\s*')\d+\.\d+\.\d+(')", rf"\g<1>{ver}\g<2>"),
                (r"(status\.studioVersion \|\|\s*')\d+\.\d+\.\d+(')", rf"\g<1>{ver}\g<2>"),
            ],
        ),
        (
            "packages/mcp-studio/ui/components/TelemetryFooter.tsx",
            [(r"(status\.studioVersion \|\|\s*')\d+\.\d+\.\d+(')", rf"\g<1>{ver}\g<2>")],
        ),
        (
            "packages/playground/index.html",
            [(r"(Ad Astra // LONE TRAIL )v\d+\.\d+\.\d+", rf"\g<1>v{ver}")],
        ),
        (
            "packages/deployer/ad-astra-main.js",
            [
                (r"(AD ASTRA OVERLAY )v\d+\.\d+\.\d+", rf"\g<1>v{ver}"),
                (r"(version:\s*')\d+\.\d+\.\d+(')", rf"\g<1>{ver}\g<2>"),
            ],
        ),
        (
            "packages/deployer/patch_asar.py",
            [
                # Strictly preserve MARK_V3, V3_SNIPPET, V3_SNIPPET_RE, PATCHER_VERSION!
                (r"(AD ASTRA )v\d+\.\d+\.\d+( // Lossless)", rf"\g<1>v{ver}\g<2>"),
                (r"(\[ensure\] Ad Astra )v\d+\.\d+\.\d+", rf"\g<1>v{ver}"),
                (r"(\[OK\] Ad Astra )v\d+\.\d+\.\d+( deployed)", rf"\g<1>v{ver}\g<2>"),
                (r'(description="Ad Astra )v\d+\.\d+\.\d+( Lossless)', rf"\g<1>v{ver}\g<2>"),
                (r'(help="Inject Ad Astra )v\d+\.\d+\.\d+( into app\.asar")', rf"\g<1>v{ver}\g<2>"),
            ],
        ),
        (
            "packages/deployer/sync_plugin.py",
            [
                (r'("version"\s*:\s*")\d+\.\d+\.\d+(")', rf"\g<1>{ver}\g<2>"),
                (r"(Ad Astra // LONE TRAIL )v\d+\.\d+\.\d+", rf"\g<1>v{ver}"),
            ],
        ),
        (
            "README.md",
            [(r"(# Ad Astra // LONE TRAIL \(孤星\) )v\d+\.\d+\.\d+", rf"\g<1>v{ver}")],
        ),
        (
            "docs/ACCEPTANCE_CHECKLIST.md",
            [(r"(# Ad Astra // LONE TRAIL )v\d+\.\d+\.\d+", rf"\g<1>v{ver}")],
        ),
        (
            "docs/DESIGN_SYSTEM.md",
            [(r"(# Ad Astra // LONE TRAIL Design System Spec \()v\d+\.\d+\.\d+(\))", rf"\g<1>v{ver}\g<2>")],
        ),
        (
            "ad-astra-xhs/cards.html",
            [
                (r"(Ad Astra // LONE TRAIL )v\d+\.\d+\.\d+", rf"\g<1>v{ver}"),
                (r"(AD ASTRA // LONE TRAIL )v\d+\.\d+\.\d+", rf"\g<1>v{ver}"),
                (r"(AD ASTRA STUDIO )v\d+\.\d+\.\d+", rf"\g<1>v{ver}"),
            ],
        ),
        (
            "ad-astra-xhs/copy.md",
            [(r"(# Ad Astra // LONE TRAIL )v\d+\.\d+\.\d+", rf"\g<1>v{ver}")],
        ),
    ]


def apply_version(target_ver: str, dry_run: bool = False) -> list[str]:
    changed: list[str] = []
    for rel_path, patterns in build_version_rules(target_ver):
        fp = REPO_ROOT / rel_path
        if not fp.exists():
            continue
        orig = fp.read_text(encoding="utf-8")
        updated = orig
        for pat, repl in patterns:
            updated = re.sub(pat, repl, updated)
        if updated != orig:
            changed.append(rel_path)
            if not dry_run:
                fp.write_text(updated, encoding="utf-8")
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


def build_runtime_release_assets(version: str) -> tuple[Path, Path]:
    sync_mod = load_sync_plugin_module()
    plugin_json = {**sync_mod.PLUGIN_JSON, "version": version}

    overlay_sources: dict[str, Path] = {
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

    bundle_path.write_bytes(bundle_bytes)
    manifest_payload = {
        "schemaVersion": 1,
        "version": version,
        "generatedAt": generated_at,
        "bundleName": bundle_path.name,
        "bundleSha256": bundle_sha,
        "bundleSize": len(bundle_bytes),
        "files": manifest_files,
    }
    manifest_path.write_text(json.dumps(manifest_payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[release-bundle] built {bundle_path.name} ({len(bundle_bytes)} bytes, sha256={bundle_sha[:12]}) + ad-astra-manifest.json")
    return bundle_path, manifest_path


def build_market_release_tarball() -> Path:
    agy_market_path = REPO_ROOT / "agy-market.json"
    asset_name = "ad-astra-studio.tar.gz"
    if agy_market_path.exists():
        agy_meta = json.loads(agy_market_path.read_text(encoding="utf-8"))
        configured = str(agy_meta.get("releaseAsset", "")).strip()
        if configured:
            asset_name = configured

    run_step(["npm", "run", "pack:release"])
    tarball_path = RELEASE_DIR / asset_name
    if not tarball_path.exists():
        raise SystemExit(f"Expected AGY Market release tarball not found: {tarball_path}")
    tarball_bytes = tarball_path.read_bytes()
    tarball_sha = sha256_bytes(tarball_bytes)
    print(f"[release-tarball] built {tarball_path.name} ({len(tarball_bytes)} bytes, sha256={tarball_sha[:12]})")
    return tarball_path


def run_build_and_sync(version: str) -> None:
    run_step(["npm", "run", "typecheck"])
    run_step(["npm", "run", "build"])
    run_step(["node", "--check", "packages/host-overlay/dist/overlay.js"])
    run_step(["node", "--check", "packages/mcp-studio/dist/server.mjs"])
    run_step([sys.executable, "packages/deployer/patch_asar.py", "--sync-assets"])
    run_step([sys.executable, "packages/deployer/patch_asar.py", "--dry-run"])
    run_step([sys.executable, "packages/deployer/sync_plugin.py", "--sync"])
    run_step([sys.executable, "packages/deployer/sync_plugin.py", "--check"])
    build_runtime_release_assets(version)
    build_market_release_tarball()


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


def should_skip(rel_path: Path) -> bool:
    for part in rel_path.parts[:-1]:
        if part in EXCLUDE_DIRS:
            return True
    name = rel_path.name
    if name in EXCLUDE_FILES:
        return True
    if any(name.endswith(sfx) for sfx in EXCLUDE_SUFFIXES):
        return True
    return False


def git_blob_sha(data: bytes) -> str:
    header = f"blob {len(data)}\0".encode("utf-8")
    return hashlib.sha1(header + data).hexdigest()


def collect_workspace_files() -> list[tuple[str, bytes, str]]:
    items: list[tuple[str, bytes, str]] = []
    for root, dirs, files in os.walk(REPO_ROOT):
        dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS]
        for fname in sorted(files):
            full = Path(root) / fname
            rel = full.relative_to(REPO_ROOT)
            if should_skip(rel):
                continue
            data = full.read_bytes()
            items.append((rel.as_posix(), data, git_blob_sha(data)))
    items.sort(key=lambda x: x[0])
    return items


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


def push_and_release(version: str, commit_msg: str, release_notes: str | None) -> tuple[str, str]:
    ref_info = gh_api(f"repos/{GITHUB_REPO}/git/ref/heads/main")
    parent_sha = ref_info["object"]["sha"]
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
    tree = gh_api(
        f"repos/{GITHUB_REPO}/git/trees",
        method="POST",
        payload={"tree": tree_entries},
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
        f"repos/{GITHUB_REPO}/git/refs/heads/main",
        method="PATCH",
        payload={"sha": new_sha, "force": False},
    )
    print(f"[sync] updated main -> {new_sha}")

    tag = f"v{version}"
    body_text = release_notes or f"## Ad Astra // LONE TRAIL {tag}\n\n- {commit_msg}\n"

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
                "target_commitish": "main",
                "name": f"Ad Astra // LONE TRAIL {tag}",
                "body": body_text,
                "draft": False,
                "prerelease": False,
                "make_latest": "true",
            },
        )
    else:
        rel_out = gh_api(
            f"repos/{GITHUB_REPO}/releases",
            method="POST",
            payload={
                "tag_name": tag,
                "target_commitish": new_sha,
                "name": f"Ad Astra // LONE TRAIL {tag}",
                "body": body_text,
                "draft": False,
                "prerelease": False,
                "make_latest": "true",
            },
        )

    release_url = str(rel_out.get("html_url", f"https://github.com/{GITHUB_REPO}/releases/tag/{tag}"))
    print(f"[release] published {tag} -> {release_url}")
    bundle_path, manifest_path = build_runtime_release_assets(version)
    tarball_path = build_market_release_tarball()
    upload_release_assets(tag, [bundle_path, manifest_path, tarball_path])
    return new_sha, release_url


def main() -> int:
    ap = argparse.ArgumentParser(description="Ad Astra automated version bump & GitHub release tool")
    ap.add_argument("--bump", choices=["patch", "minor", "major"], default="patch", help="Semver bump level (default: patch)")
    ap.add_argument("--version", help="Explicit target version X.Y.Z")
    ap.add_argument("--no-bump", action="store_true", help="Keep current package.json version")
    ap.add_argument("--build", action="store_true", help="Run typecheck, build, ASAR & plugin sync checks")
    ap.add_argument("--push", action="store_true", help="Push main branch and create/update GitHub Release vX.Y.Z")
    ap.add_argument("--message", help="Commit message when pushing")
    ap.add_argument("--notes", help="Optional release notes body")
    ap.add_argument("--dry-run", action="store_true", help="Preview version changes without writing or pushing")
    args = ap.parse_args()

    current_ver = read_current_version()
    if args.no_bump:
        target_ver = current_ver
    elif args.version:
        if not SEMVER_RE.match(args.version.strip()):
            raise SystemExit(f"Invalid --version format (expected X.Y.Z): {args.version!r}")
        target_ver = args.version.strip()
    else:
        target_ver = compute_next_version(current_ver, args.bump)

    print(f"[version] current={current_ver} -> target={target_ver}")
    changed = apply_version(target_ver, dry_run=args.dry_run)
    for rel in changed:
        print(f"  [{'dry-run' if args.dry_run else 'updated'}] {rel}")

    if args.dry_run:
        return 0

    if args.build:
        run_build_and_sync(target_ver)

    if args.push:
        msg = args.message or f"release(v{target_ver}): bump version to v{target_ver} and publish build"
        push_and_release(target_ver, msg, args.notes)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
